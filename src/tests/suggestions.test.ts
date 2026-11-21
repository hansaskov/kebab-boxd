import { describe, expect, it } from "vitest";
import type { Database } from "@src/db";
import { isProblem } from "@src/db/problem";
import type { Place } from "@src/restaurants/google-maps";
import type { Address } from "@src/restaurants/nominatim";
import AdminRestaurantsPage from "@src/pages/admin/restaurants/index.astro";
import { renderPage } from "@src/tests/container";
import { createTestDatabase, insertRestaurant, insertUser, signIn } from "@src/tests/database";

const shareLink = "https://maps.app.goo.gl/XEqFEXq6aNBqJRFJA";

const shawarmaVillage: Place = {
	name: "Shawarma Village",
	googleMapsId: "0x464cdf40a60240ff:0x42ef3a5ea295d42e",
	latitude: 55.3956231,
	longitude: 10.3827639,
};

const address: Address = { addressLine1: "Kongensgade 13", postalCode: "5000", city: "Odense", country: "Denmark" };

async function queue(db: Database, userId: number, link = shareLink) {
	const result = await db.suggestionQueue.queue(userId, link);
	if (isProblem(result)) throw new Error(`The link was not queued: ${result.problem}.`);
	return result.id;
}

describe("the SuggestionQueue", () => {
	it("turns a link into a pending Restaurant suggested by the User, and lets the link go", async () => {
		const { client, db } = createTestDatabase();
		const ada = insertUser(client, "ada");

		const result = await db.suggestionQueue.finish(await queue(db, ada.id), shawarmaVillage, address);

		expect(result.status).toBe("suggested");
		const restaurant = client.query.restaurants.findFirst({ with: { location: true } }).sync();
		expect(restaurant).toMatchObject({ name: "Shawarma Village", googleMapsId: shawarmaVillage.googleMapsId, status: "pending", suggestedBy: ada.id });
		expect(restaurant?.location).toMatchObject({ ...address, latitude: shawarmaVillage.latitude, longitude: shawarmaVillage.longitude });
		expect(client.query.suggestionQueue.findMany().sync()).toEqual([]);
	});

	it("knows a Restaurant that is approved or pending by its GoogleMapsId or by its name close by, but not a rejected one", async () => {
		const { client, db } = createTestDatabase();
		const admin = insertUser(client, "root_admin", "admin");
		const ada = insertUser(client, "ada");
		const finish = async (place: Place) => (await db.suggestionQueue.finish(await queue(db, ada.id), place, address)).status;
		const first = await db.suggestionQueue.finish(await queue(db, ada.id), { ...shawarmaVillage, name: "Døner Village" }, address);
		if (first.status !== "suggested") throw new Error(`The first link became ${first.status}.`);

		expect(await finish({ ...shawarmaVillage, name: "Another name" })).toBe("duplicate");
		expect(await finish({ ...shawarmaVillage, googleMapsId: "0x1:0x2", name: "DØNER VILLAGE", latitude: 55.3962 })).toBe("duplicate");
		expect(await finish({ ...shawarmaVillage, googleMapsId: "0x1:0x3", name: "Doner Village", latitude: 55.3962 })).toBe("suggested");
		expect(await finish({ ...shawarmaVillage, googleMapsId: "0x1:0x4", name: "Døner Village", latitude: 56.1567, longitude: 10.2108 })).toBe("suggested");

		await db.restaurants.decide(admin.id, first.id, "approved");
		expect(await finish({ ...shawarmaVillage, name: "Døner Village" })).toBe("duplicate");

		await db.restaurants.decide(admin.id, first.id, "rejected");
		expect(await finish({ ...shawarmaVillage, name: "Døner Village" })).toBe("suggested");
	});
});

describe("the Restaurants of the admin console", () => {
	it("give each Restaurant its own decision, and offer none for several at once", async () => {
		const { client, db } = createTestDatabase();
		const admin = insertUser(client, "root_admin", "admin");
		insertRestaurant(client, "Mangal Express");
		insertRestaurant(client, "Bosporus Grill", { status: "approved" });
		const session = await signIn(db, admin.id);

		const waiting = await renderPage(AdminRestaurantsPage, { db, session }, "/admin/restaurants");
		const approved = await renderPage(AdminRestaurantsPage, { db, session }, "/admin/restaurants?status=approved");

		expect(waiting.html).toContain('aria-label="Approve Mangal Express"');
		expect(waiting.html).toContain('aria-label="Reject Mangal Express"');
		expect(approved.html).toContain('aria-label="Reject Bosporus Grill"');
		expect(approved.html).not.toContain('aria-label="Approve Bosporus Grill"');
		expect([waiting.html, approved.html].join("")).not.toMatch(/type="checkbox"|selected<\/button>/);
	});
});
