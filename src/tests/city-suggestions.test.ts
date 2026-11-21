import { describe, expect, it } from "vitest";
import type { Database } from "@src/db";
import type { Client } from "@src/db/client";
import { isProblem } from "@src/db/problem";
import * as s from "@src/db/schema";
import AdminCitiesPage from "@src/pages/admin/cities/index.astro";
import AdminPage from "@src/pages/admin/index.astro";
import CitiesPage from "@src/pages/cities.astro";
import SuggestCityPage from "@src/pages/suggestions/cities.astro";
import { loadSampleCityList } from "@src/tests/cities";
import { renderPage } from "@src/tests/container";
import { allowed, createTestDatabase, firstPage, insertUser, signIn } from "@src/tests/database";

const odense = { id: 2615876, name: "Odense" };
const copenhagen = { id: 2618425, name: "Copenhagen" };
const sixCities = [
	odense,
	copenhagen,
	{ id: 2657896, name: "Zürich" },
	{ id: 2624652, name: "Århus" },
	{ id: 2618415, name: "Køge" },
	{ id: 2988507, name: "Paris" },
];

async function setUp() {
	const { client, db } = createTestDatabase();
	const admin = insertUser(client, "root_admin", "admin");
	const ada = insertUser(client, "ada");
	await loadSampleCityList(db, admin.id);
	return { client, db, admin, ada };
}

async function suggest(db: Database, userId: number, city = odense) {
	const result = await db.citySuggestions.suggest(userId, city.id, city.name);
	if (isProblem(result)) throw new Error(`The city was not suggested: ${result.problem}.`);
	return result.id;
}

function problemOf(result: unknown) {
	return isProblem(result) ? result.problem : "allowed";
}

function suggestionsIn(client: Client) {
	return client.query.citySuggestions.findMany({ columns: { cityId: true, status: true, citySearchId: true }, orderBy: { id: "asc" } }).sync();
}

function searchesIn(client: Client) {
	return client.query.citySearches.findMany({ columns: { id: true, cityId: true, startedBy: true }, orderBy: { id: "asc" } }).sync();
}

describe("a CitySuggestion", () => {
	it("is made by a User for a City on the CityList and waits for an Admin", async () => {
		const { client, db, ada } = await setUp();

		await suggest(db, ada.id);

		expect(suggestionsIn(client)).toEqual([{ cityId: odense.id, status: "waiting", citySearchId: null }]);
		expect(problemOf(await db.citySuggestions.suggest(ada.id, 999_999_999, "Atlantis"))).toBe("city-not-found");
	});

	it("is refused for a City that already waits, is being searched or has been searched", async () => {
		const { client, db, admin, ada } = await setUp();
		const bob = insertUser(client, "bob");
		await suggest(db, ada.id);
		await db.citySearches.start(admin.id, copenhagen.id, copenhagen.name);

		expect(problemOf(await db.citySuggestions.suggest(bob.id, odense.id, odense.name))).toBe("city-suggested");
		expect(problemOf(await db.citySuggestions.suggest(bob.id, copenhagen.id, copenhagen.name))).toBe("city-search-running");

		client.update(s.citySearches).set({ status: "finished" }).run();
		expect(problemOf(await db.citySuggestions.suggest(bob.id, copenhagen.id, copenhagen.name))).toBe("city-searched");
	});

	it("waits at most five at a time for each User", async () => {
		const { db, ada } = await setUp();
		for (const city of sixCities.slice(0, 5)) await suggest(db, ada.id, city);

		expect(problemOf(await db.citySuggestions.suggest(ada.id, sixCities[5]!.id, sixCities[5]!.name))).toBe("city-suggestions-full");
	});

	it("starts a CitySearch of its City when an Admin accepts it, and stays with the User as accepted", async () => {
		const { client, db, admin, ada } = await setUp();
		const id = await suggest(db, ada.id);

		await db.citySuggestions.decide(admin.id, id, "accepted");

		const [search] = searchesIn(client);
		expect(search).toMatchObject({ cityId: odense.id, startedBy: admin.id });
		expect(suggestionsIn(client)).toEqual([{ cityId: odense.id, status: "accepted", citySearchId: search!.id }]);
		expect(problemOf(await db.citySuggestions.decide(admin.id, id, "accepted"))).toBe("city-suggestion-not-found");
	});

	it("joins the CitySearch of its City that runs again after it failed, when an Admin accepts it", async () => {
		const { client, db, admin, ada } = await setUp();
		const failed = allowed(await db.citySearches.start(admin.id, odense.id, odense.name));
		client.update(s.citySearches).set({ status: "failed" }).run();
		const id = await suggest(db, ada.id);
		await db.citySearches.retry(admin.id, failed.id);

		await db.citySuggestions.decide(admin.id, id, "accepted");

		expect(searchesIn(client)).toHaveLength(1);
		expect(suggestionsIn(client)).toEqual([{ cityId: odense.id, status: "accepted", citySearchId: failed.id }]);
	});

	it("is accepted when an Admin starts a CitySearch of its City", async () => {
		const { client, db, admin, ada } = await setUp();
		await suggest(db, ada.id);

		const search = allowed(await db.citySearches.start(admin.id, odense.id, odense.name));

		expect(suggestionsIn(client)).toEqual([{ cityId: odense.id, status: "accepted", citySearchId: search.id }]);
	});

	it("is removed when an Admin declines it, so the City can be suggested again", async () => {
		const { client, db, admin, ada } = await setUp();
		const id = await suggest(db, ada.id);

		await db.citySuggestions.decide(admin.id, id, "declined");

		expect(suggestionsIn(client)).toEqual([]);
		expect(searchesIn(client)).toEqual([]);
		expect(problemOf(await db.citySuggestions.suggest(ada.id, odense.id, odense.name))).toBe("allowed");
	});

	it("is decided only by an Admin", async () => {
		const { db, ada } = await setUp();
		const id = await suggest(db, ada.id);

		expect(problemOf(await db.citySuggestions.decide(ada.id, id, "declined"))).toBe("forbidden");
		expect(problemOf(await db.citySuggestions.listWaiting(ada.id, firstPage))).toBe("forbidden");
	});

	it("is counted while it waits", async () => {
		const { client, db, admin, ada } = await setUp();
		const count = async () => allowed(await db.cities.counts(admin.id)).suggested;
		const accepted = await suggest(db, ada.id, odense);
		const declined = await suggest(db, ada.id, copenhagen);
		await suggest(db, ada.id, sixCities[2]);
		expect(await count()).toBe(3);

		await db.citySuggestions.decide(admin.id, accepted, "accepted");
		await db.citySuggestions.decide(admin.id, declined, "declined");
		expect(await count()).toBe(1);

		await db.users.delete(ada.id, "ada");
		expect(await count()).toBe(0);
		expect(suggestionsIn(client)).toEqual([]);
	});
});

describe("the page to suggest a City", () => {
	it("tells the User which Cities are suggested or searched, and lists their own suggestions", async () => {
		const { client, db, admin, ada } = await setUp();
		const bob = insertUser(client, "bob");
		await suggest(db, bob.id, odense);
		await db.citySearches.start(admin.id, copenhagen.id, copenhagen.name);
		await suggest(db, ada.id, sixCities[3]);
		const session = await signIn(db, ada.id);

		const odenseResult = await renderPage(SuggestCityPage, { db, session }, "/suggestions/cities?q=odense");
		const copenhagenResult = await renderPage(SuggestCityPage, { db, session }, "/suggestions/cities?q=copenhagen");
		const zurichResult = await renderPage(SuggestCityPage, { db, session }, "/suggestions/cities?q=zurich");

		const tag = (label: string) => `<span class="tag shrink-0">${label}</span>`;
		expect(odenseResult.html).toContain(tag("Suggested"));
		expect(copenhagenResult.html).toContain(tag("Being searched"));
		expect(zurichResult.html).toContain('aria-label="Suggest Zürich"');
		expect(zurichResult.html).toMatch(/Århus<\/p>[\s\S]*<span class="tag shrink-0">Waiting<\/span>/);
	});
});

describe("the Cities of the admin console", () => {
	it("list the suggested Cities with a way to accept or decline each, and the searched Cities on their own tab", async () => {
		const { db, admin, ada } = await setUp();
		await suggest(db, ada.id, odense);
		await db.citySearches.start(admin.id, copenhagen.id, copenhagen.name);
		const session = await signIn(db, admin.id);

		const suggested = await renderPage(AdminCitiesPage, { db, session }, "/admin/cities");
		const searched = await renderPage(AdminCitiesPage, { db, session }, "/admin/cities?list=searched");

		expect(suggested.html).toContain('aria-label="Accept Odense"');
		expect(suggested.html).toContain('aria-label="Decline Odense"');
		expect(suggested.html).not.toContain("Copenhagen");
		expect(searched.html).toContain("Copenhagen");
		expect(searched.html).not.toContain('aria-label="Accept Odense"');
	});
});

async function searchToTheEnd(db: Database, adminId: number, city: { id: number; name: string }) {
	const search = allowed(await db.citySearches.start(adminId, city.id, city.name));
	await db.citySearches.saveCandidates(search.id, { places: [], server: "overpass.example", failures: [] });
	return search.id;
}

describe("the added Cities", () => {
	it("are the Cities a CitySearch has finished for, each once with its latest search, the most populous first", async () => {
		const { client, db, admin } = await setUp();
		await searchToTheEnd(db, admin.id, odense);
		const latest = await searchToTheEnd(db, admin.id, odense);
		await searchToTheEnd(db, admin.id, copenhagen);
		await db.citySearches.start(admin.id, sixCities[2]!.id, sixCities[2]!.name);

		const { items } = await db.cities.listAdded(firstPage);

		expect(items.map((city) => city.name)).toEqual(["Copenhagen", "Odense"]);
		expect(client.query.addedCities.findFirst({ columns: { citySearchId: true }, where: { cityId: odense.id } }).sync()).toEqual({ citySearchId: latest });
		expect(allowed(await db.cities.counts(admin.id)).added).toBe(2);
	});

	it("are listed to everyone, each leading to its map, and counted in the admin console", async () => {
		const { client, db, admin, ada } = await setUp();
		await searchToTheEnd(db, admin.id, odense);
		await suggest(db, ada.id, copenhagen);

		const page = await renderPage(CitiesPage, { db, session: null }, "/cities");
		const overview = await renderPage(AdminPage, { db, session: await signIn(db, admin.id) }, "/admin");

		expect(page.response.status).toBe(200);
		expect(page.html).toContain(`href="/explore?q=Odense&amp;city=${odense.id}"`);
		expect(page.html).toContain("0 restaurants");
		expect(overview.html).toMatch(/Suggested<\/span><span class="t-body block font-medium">1</);
		expect(overview.html).toMatch(/Added<\/span><span class="t-body block font-medium">1</);
		expect(client.query.addedCities.findMany().sync()).toHaveLength(1);
	});
});
