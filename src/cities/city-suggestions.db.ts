import { eq } from "drizzle-orm";
import { authorizedSubjectRead, authorizedSubjectWrite } from "@src/db/authorize";
import { beginSearch, findRunningSearch, hasFinishedSearch } from "@src/cities/city-searches.db";
import { findCity, searchCities, type City } from "@src/cities/cities.db";
import { maxWaitingCitySuggestionsPerUser, type CityProgress, type CitySuggestionDecision } from "@src/cities/city-suggestions";
import type { Client, Transaction } from "@src/db/client";
import { cursorList } from "@src/db/pagination";
import { isProblem, problem, type Problem } from "@src/db/problem";
import * as s from "@src/db/schema";
import type { PageRequest } from "@src/pagination";

const newestPages = cursorList("citySuggestions", ["id"], "desc");
const oldestPages = cursorList("citySuggestions", ["id"], "asc");

const cityColumns = { cityId: true, name: true, region: true, countryCode: true, latitude: true, longitude: true, population: true } as const;

function countWaitingBy(tx: Transaction, userId: number) {
	return tx.query.citySuggestions.findMany({ columns: { id: true }, where: { suggestedBy: userId, status: "waiting" } }).sync().length;
}

function findWaiting(tx: Transaction, where: { id: number } | { cityId: number }) {
	return tx.query.citySuggestions.findFirst({ columns: { id: true, ...cityColumns }, where: { ...where, status: "waiting" } }).sync();
}

async function progressOf(client: Client, cities: City[]): Promise<Map<number, CityProgress>> {
	const cityIds = cities.map((city) => city.id);
	const [searches, suggestions] = await Promise.all([
		client.query.citySearches.findMany({ columns: { cityId: true, status: true }, where: { cityId: { in: cityIds }, status: { ne: "failed" } } }),
		client.query.citySuggestions.findMany({ columns: { cityId: true }, where: { cityId: { in: cityIds }, status: "waiting" } }),
	]);
	const progress = new Map<number, CityProgress>();
	for (const { cityId, status } of searches) {
		if (status === "finished" && !progress.has(cityId)) progress.set(cityId, "searched");
		else if (status !== "finished") progress.set(cityId, "searching");
	}
	for (const { cityId } of suggestions) if (!progress.has(cityId)) progress.set(cityId, "suggested");
	return progress;
}

export function createCitySuggestions(client: Client, wake: () => void) {
	return {
		async findCities(query: string, limit: number, viewerId: number | null) {
			return authorizedSubjectRead(client, viewerId, "city:suggest", async (): Promise<(City & { progress: CityProgress | undefined })[]> => {
				const cities = searchCities(client, query, limit);
				if (cities.length === 0) return [];
				const progress = await progressOf(client, cities);
				return cities.map((city) => ({ ...city, progress: progress.get(city.id) }));
			});
		},

		async suggest(userId: number, cityId: number, cityName: string): Promise<{ id: number } | Problem> {
			return authorizedSubjectWrite(client, userId, "city:suggest", (tx): { id: number } | Problem => {
				const city = findCity(tx, cityId, cityName);
				if (!city) return problem("city-not-found");
				if (findWaiting(tx, { cityId })) return problem("city-suggested");
				if (findRunningSearch(tx, cityId)) return problem("city-search-running");
				if (hasFinishedSearch(tx, cityId)) return problem("city-searched");
				if (countWaitingBy(tx, userId) >= maxWaitingCitySuggestionsPerUser) return problem("city-suggestions-full");
				const { id, ...copy } = city;
				return tx
					.insert(s.citySuggestions)
					.values({ ...copy, cityId: id, suggestedBy: userId })
					.returning({ id: s.citySuggestions.id })
					.get();
			});
		},

		async listBy(viewerId: number | null, page: PageRequest) {
			return authorizedSubjectRead(client, viewerId, "city:suggest", (viewer) =>
				newestPages(page, (seek) =>
					client.query.citySuggestions.findMany({
						columns: { id: true, cityId: true, name: true, region: true, countryCode: true, status: true, createdAt: true },
						...seek({ suggestedBy: viewer.id }),
					}),
				),
			);
		},

		async listWaiting(viewerId: number | null, page: PageRequest) {
			return authorizedSubjectRead(client, viewerId, "admin-console:view", () =>
				oldestPages(page, (seek) =>
					client.query.citySuggestions.findMany({
						columns: { id: true, ...cityColumns, createdAt: true },
						with: { suggester: { columns: { username: true, fullname: true } } },
						...seek({ status: "waiting" }),
					}),
				),
			);
		},

		async decide(actorId: number, id: number, decision: CitySuggestionDecision): Promise<{ id: number } | Problem> {
			const result = authorizedSubjectWrite(client, actorId, "city-suggestion:decide", (tx): { id: number } | Problem => {
				const suggestion = findWaiting(tx, { id });
				if (!suggestion) return problem("city-suggestion-not-found");
				if (decision === "declined") {
					tx.delete(s.citySuggestions).where(eq(s.citySuggestions.id, id)).run();
					return { id };
				}
				const { id: suggestionId, cityId, ...city } = suggestion;
				const running = findRunningSearch(tx, cityId);
				if (!running) return beginSearch(tx, actorId, { ...city, id: cityId });
				tx.update(s.citySuggestions).set({ status: "accepted", citySearchId: running.id }).where(eq(s.citySuggestions.id, suggestionId)).run();
				return running;
			});
			if (!isProblem(result) && decision === "accepted") wake();
			return result;
		},
	};
}
