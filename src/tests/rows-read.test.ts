import { beforeAll, describe, expect, it } from "vitest";
import { exploreMapSize } from "@src/map/explore";
import { isProblem } from "@src/db/problem";
import { viewport } from "@src/map/viewport";
import type { PageRequest } from "@src/pagination";
import { openLargeDatabase, type Measured, type MeasuredDatabase } from "@src/tests/durable-database";
import type { PlannedStatement } from "@src/tests/durable-database-worker";

const page: PageRequest = { limit: 10, cursor: undefined };
const preview: PageRequest = { limit: 5, cursor: undefined };
const odenseId = 2615876;

interface Call {
	measure: (db: MeasuredDatabase) => Promise<Measured<unknown>>;
	budget: number;
	grows?: string;
	limitedBy?: string;
	scansTable?: string;
	findsNothing?: string;
}

function tableScans({ plan }: PlannedStatement): string[] {
	const lines = plan.map((line) => line.trim());
	const subqueries = new Set(lines.flatMap((line) => /^(?:CO-ROUTINE|MATERIALIZE) (.+)$/.exec(line)?.[1] ?? []));
	return lines.filter((line) => {
		const target = /^SCAN (.+)$/.exec(line)?.[1];
		return (
			target !== undefined &&
			!target.includes(" USING ") &&
			!subqueries.has(target) &&
			!target.startsWith("(subquery") &&
			target !== "CONSTANT ROW" &&
			!/^\d+-ROW VALUES CLAUSE$/.test(target) &&
			!/ VIRTUAL TABLE INDEX \d+:M/.test(target)
		);
	});
}

function itemCount(value: unknown): number | undefined {
	if (Array.isArray(value)) return value.length;
	if (typeof value !== "object" || value === null) return undefined;
	if ("items" in value && Array.isArray(value.items)) return value.items.length;
	if ("page" in value) return itemCount(value.page);
	return undefined;
}

const largeSiteGrowth = 4;

async function expectCheap({ measure, budget, grows, limitedBy, scansTable, findsNothing }: Call, small: MeasuredDatabase, large: MeasuredDatabase) {
	const inSmall = await measure(small);
	const inLarge = await measure(large);
	const scans = inLarge.statements.flatMap(tableScans);
	const found = inLarge.value !== undefined && inLarge.value !== null && itemCount(inLarge.value) !== 0;

	expect(isProblem(inLarge.value), "was refused").toBe(false);
	expect(found, findsNothing ? `finds nothing: ${findsNothing}` : "finds something").toBe(!findsNothing);
	expect(inLarge.rowsRead, "reads more rows than its budget").toBeLessThanOrEqual(budget);
	if (grows) expect(inLarge.rowsRead, `grows with the site: ${grows}`).toBeGreaterThan(inSmall.rowsRead);
	else if (limitedBy) expect(inLarge.rowsRead, `grows as fast as the site, though ${limitedBy}`).toBeLessThan((inSmall.rowsRead * largeSiteGrowth) / 2);
	else expect(inLarge.rowsRead, "reads more rows as the site grows").toBe(inSmall.rowsRead);
	if (scansTable) expect(scans, `scans a table: ${scansTable}`).not.toEqual([]);
	else expect(scans, "scans a whole table").toEqual([]);
}

function describeCalls(title: string, calls: Record<string, Call>) {
	describe(title, () => {
		let small: MeasuredDatabase;
		let large: MeasuredDatabase;
		beforeAll(async () => {
			[small, large] = await Promise.all([openLargeDatabase(1), openLargeDatabase(largeSiteGrowth)]);
		});

		for (const [name, call] of Object.entries(calls)) it(name, () => expectCheap(call, small, large));
	});
}

function mapOf(db: MeasuredDatabase, zoom: number) {
	return db.measure("restaurants", "listClusters", { center: db.subjects.center, zoom });
}

const explorePage: PageRequest = { limit: 5, cursor: undefined };

function exploreAt(db: MeasuredDatabase, zoom: number, page = explorePage) {
	return db.measure("restaurants", "explore", { search: undefined, cityId: undefined, requested: { center: db.subjects.center, zoom }, page }, null);
}

function nextPageOf(explored: Awaited<ReturnType<typeof exploreAt>>["value"]) {
	return explored.found ? explored.mostReviewed?.next : undefined;
}

describeCalls("the rows each call of the database reads to show a page", {
	"sessions.open, on every page a User opens": {
		measure: (db) => db.measure("sessions", "open", db.subjects.sessionToken, { takeActionOutcome: true }),
		budget: 30,
	},
	"reviews.listEveryone, the Feed of a Visitor": {
		measure: (db) => db.measure("reviews", "listEveryone", null, page),
		budget: 150,
	},
	"reviews.listEveryone, its next page": {
		measure: async (db) => {
			const first = await db.measure("reviews", "listEveryone", null, page);
			return db.measure("reviews", "listEveryone", null, { ...page, cursor: first.value.next });
		},
		budget: 170,
	},
	"reviews.listEveryone, for a User": {
		measure: (db) => db.measure("reviews", "listEveryone", db.subjects.viewerId, page),
		budget: 180,
	},
	"reviews.listFollowed, the Feed of a User": {
		measure: (db) => db.measure("reviews", "listFollowed", db.subjects.viewerId, page),
		budget: 200,
	},
	"reviews.listByRestaurant": {
		measure: (db) => db.measure("reviews", "listByRestaurant", db.subjects.restaurantId, null, page),
		budget: 150,
	},
	"reviews.listOnProfile, the Reviews a Visitor sees": {
		measure: (db) => db.measure("reviews", "listOnProfile", "author", null, page),
		budget: 150,
	},
	"reviews.listOnProfile, on the own Profile": {
		measure: (db) => db.measure("reviews", "listOnProfile", "author", db.subjects.authorId, page),
		budget: 100,
	},
	"reviews.findById": {
		measure: (db) => db.measure("reviews", "findById", db.subjects.reviewId, null),
		budget: 15,
	},
	"restaurants.findById": {
		measure: (db) => db.measure("restaurants", "findById", db.subjects.restaurantId, db.subjects.viewerId),
		budget: 10,
	},
	"restaurants.list, the best rated on the search page": {
		measure: (db) => db.measure("restaurants", "list", "", "top-rated", preview),
		budget: 15,
	},
	"restaurants.list, the most reviewed": {
		measure: (db) => db.measure("restaurants", "list", "", "popular", page),
		budget: 25,
	},
	"restaurants.list, the newest": {
		measure: (db) => db.measure("restaurants", "list", "", "newest", page),
		budget: 25,
	},
	"restaurants.list, with a search": {
		measure: (db) => db.measure("restaurants", "list", "kebab", "top-rated", page),
		budget: 200,
	},
	"restaurants.list, with a search few restaurants match": {
		measure: (db) => db.measure("restaurants", "list", "funen kebab 2", "top-rated", page),
		budget: 40,
	},
	"restaurants.list, with a search of two letters": {
		measure: (db) => db.measure("restaurants", "list", "fu", "top-rated", page),
		budget: 150,
	},
	"restaurants.listNamed, the Restaurants named like a search on the explore page": {
		measure: (db) => db.measure("restaurants", "listNamed", "kebab", "popular", preview),
		budget: 200,
	},
	"restaurants.listNamed, with a search few names match": {
		measure: (db) => db.measure("restaurants", "listNamed", "funen kebab 2", "popular", preview),
		budget: 40,
	},
	"restaurants.listNamed, with a search no name matches": {
		measure: (db) => db.measure("restaurants", "listNamed", "odense", "popular", preview),
		budget: 10,
		findsNothing: "no Restaurant is named Odense",
	},
	"restaurants.listClusters, the map of a part of a city": {
		measure: (db) => mapOf(db, 14),
		budget: 200,
	},
	"restaurants.listClusters, the map of a city": {
		measure: (db) => mapOf(db, 13),
		budget: 250,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.listClusters, the map of a continent": {
		measure: (db) => mapOf(db, 4),
		budget: 600,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.findBestRatedIn, feeling lucky in a city": {
		measure: (db) => db.measure("restaurants", "findBestRatedIn", viewport(db.subjects.center, 13, exploreMapSize).bounds),
		budget: 100,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.pickApproved, feeling lucky without a search": {
		measure: (db) => db.measure("restaurants", "pickApproved", 0.5),
		budget: 10,
	},
	"restaurants.explore, the map of a city a search finds": {
		measure: (db) => db.measure("restaurants", "explore", { search: "odense", cityId: undefined, requested: undefined, page: explorePage }, null),
		budget: 450,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.explore, the most reviewed in a city, read from the places in view": {
		measure: (db) => exploreAt(db, 13),
		budget: 350,
		limitedBy: "the stored cells and the places in view, which the size of the map limits",
	},
	"restaurants.explore, the next page of the most reviewed in a city": {
		measure: async (db) => {
			const first = await exploreAt(db, 13);
			return exploreAt(db, 13, { ...explorePage, cursor: nextPageOf(first.value) });
		},
		budget: 350,
		limitedBy: "the stored cells and the places in view, which the size of the map limits",
	},
	"restaurants.explore, the most reviewed in a continent, walked from the most reviewed of the site": {
		measure: (db) => exploreAt(db, 4),
		budget: 450,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.explore, the next page of the most reviewed in a continent": {
		measure: async (db) => {
			const first = await exploreAt(db, 4);
			return exploreAt(db, 4, { ...explorePage, cursor: nextPageOf(first.value) });
		},
		budget: 450,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.feelLucky, in a city": {
		measure: (db) => db.measure("restaurants", "feelLucky", "odense", undefined, 0.5),
		budget: 100,
		limitedBy: "the stored cells in view, which the size of the map limits",
	},
	"restaurants.listSuggestedBy": {
		measure: (db) => db.measure("restaurants", "listSuggestedBy", db.subjects.viewerId, page),
		budget: 25,
	},
	"users.search, the people with most reviews on the search page": {
		measure: (db) => db.measure("users", "search", "", "most-reviews", null, preview),
		budget: 10,
	},
	"users.search, the people who reviewed last": {
		measure: (db) => db.measure("users", "search", "", "latest-review", db.subjects.viewerId, page),
		budget: 50,
	},
	"users.search, with a search": {
		measure: (db) => db.measure("users", "search", "friend", "most-reviews", null, page),
		budget: 100,
	},
	"users.search, with a search few people match": {
		measure: (db) => db.measure("users", "search", "hidden", "most-reviews", null, page),
		budget: 20,
	},
	"users.findProfile": {
		measure: (db) => db.measure("users", "findProfile", "author", null),
		budget: 80,
	},
	"collections.list, the Favorites": {
		measure: (db) => db.measure("collections", "list", "viewer", "favorites", null, page),
		budget: 50,
	},
	"collections.list, the BucketList": {
		measure: (db) => db.measure("collections", "list", "viewer", "bucketList", null, page),
		budget: 50,
	},
	"follows.listFollowers": {
		measure: (db) => db.measure("follows", "listFollowers", "author", null, page),
		budget: 60,
	},
	"follows.listFollowing": {
		measure: (db) => db.measure("follows", "listFollowing", "viewer", null, page),
		budget: 60,
	},
	"follows.listRequests": {
		measure: (db) => db.measure("follows", "listRequests", "hidden", db.subjects.privateId, page),
		budget: 40,
	},
	"cities.search": {
		measure: (db) => db.measure("cities", "search", "odense", 5),
		budget: 2,
	},
	"cities.list, the cities of the search page": {
		measure: (db) => db.measure("cities", "list", "odense", preview),
		budget: 2,
	},
	"suggestionQueue.listBy": {
		measure: (db) => db.measure("suggestionQueue", "listBy", db.subjects.viewerId),
		budget: 10,
	},
	"history.listBySession": {
		measure: (db) => db.measure("history", "listBySession", "viewer", db.subjects.sessionId, db.subjects.viewerId, page),
		budget: 15,
	},
	"sessions.listActive": {
		measure: (db) => db.measure("sessions", "listActive", "viewer", db.subjects.viewerId),
		budget: 40,
	},
	"sessions.findActive": {
		measure: (db) => db.measure("sessions", "findActive", "viewer", db.subjects.sessionId, db.subjects.viewerId),
		budget: 40,
	},
	"personalData.findByUsername, the download of all data of a User": {
		measure: (db) => db.measure("personalData", "findByUsername", "viewer"),
		budget: 400,
	},
});

describeCalls("the rows each call of the database reads for the Admins", {
	"users.list": {
		measure: (db) => db.measure("users", "list", "", "all", db.subjects.adminId, page),
		budget: 20,
		scansTable: "it reads the users from the newest, and stops when the page is full",
	},
	"users.list, with a search": {
		measure: (db) => db.measure("users", "list", "friend", "all", db.subjects.adminId, page),
		budget: 100,
	},
	"users.countByFilter": {
		measure: (db) => db.measure("users", "countByFilter", db.subjects.adminId),
		budget: 5,
		scansTable: "it reads the three counts the triggers keep",
	},
	"restaurants.countByStatus": {
		measure: (db) => db.measure("restaurants", "countByStatus", db.subjects.adminId),
		budget: 5,
		scansTable: "it reads the three counts the triggers keep",
	},
	"restaurants.countByStatus, of the Restaurants a CitySearch found": {
		measure: (db) => db.measure("restaurants", "countByStatus", db.subjects.adminId, db.subjects.citySearchId),
		budget: 5,
	},
	"restaurants.listByStatus": {
		measure: (db) => db.measure("restaurants", "listByStatus", "pending", db.subjects.adminId, page),
		budget: 30,
	},
	"cities.status": {
		measure: (db) => db.measure("cities", "status", db.subjects.adminId),
		budget: 5,
		scansTable: "it reads the updates of the CityList from the newest, and stops at the first it needs",
	},
	"citySearches.list": {
		measure: (db) => db.measure("citySearches", "list", db.subjects.adminId, page),
		budget: 20,
		scansTable: "it reads the CitySearches from the newest, and stops when the page is full",
	},
	"citySearches.findById": {
		measure: (db) => db.measure("citySearches", "findById", db.subjects.citySearchId, db.subjects.adminId),
		budget: 30,
	},
	"users.findInAdminConsole": {
		measure: (db) => db.measure("users", "findInAdminConsole", "author", db.subjects.adminId),
		budget: 5,
	},
	"citySearches.findCities, for an Admin": {
		measure: (db) => db.measure("citySearches", "findCities", "odense", 20, db.subjects.adminId),
		budget: 5,
	},
	"citySuggestions.listWaiting": {
		measure: (db) => db.measure("citySuggestions", "listWaiting", db.subjects.adminId, page),
		budget: 30,
	},
	"cities.counts": {
		measure: (db) => db.measure("cities", "counts", db.subjects.adminId),
		budget: 5,
		scansTable: "it reads the two counts the triggers keep",
	},
	"cities.listAdded": {
		measure: (db) => db.measure("cities", "listAdded", page),
		budget: 25,
	},
	"citySuggestions.findCities": {
		measure: (db) => db.measure("citySuggestions", "findCities", "od", 10, db.subjects.viewerId),
		budget: 10,
	},
	"citySuggestions.listBy": {
		measure: (db) => db.measure("citySuggestions", "listBy", db.subjects.viewerId, page),
		budget: 10,
	},
});

describeCalls("the rows each call of the database reads for the background work", {
	"suggestionQueue.next": {
		measure: (db) => db.measure("suggestionQueue", "next"),
		budget: 5,
	},
	"citySearches.nextSearch": {
		measure: (db) => db.measure("citySearches", "nextSearch"),
		budget: 5,
		findsNothing: "no CitySearch waits",
	},
	"citySearches.nextCandidate": {
		measure: (db) => db.measure("citySearches", "nextCandidate"),
		budget: 5,
	},
	"cities.nextUpdate": {
		measure: (db) => db.measure("cities", "nextUpdate"),
		budget: 5,
		findsNothing: "no update of the CityList waits",
	},
	"retention.purge, each hour once the expired data is gone": {
		measure: async (db) => {
			await db.measure("retention", "purge", new Date());
			return db.measure("retention", "purge", new Date());
		},
		budget: 15,
	},
});

const foundAddress = { addressLine1: "Havnen 1", postalCode: "5700", city: "Svendborg", country: "Denmark" };

function placesAround({ latitude, longitude }: { latitude: number; longitude: number }, count: number) {
	return Array.from({ length: count }, (_, i) => ({
		osmId: `node/${1000 + i}`,
		name: `Found Grill ${i}`,
		latitude: latitude + i * 0.001,
		longitude,
		address: foundAddress,
	}));
}

describeCalls("the rows each step of the background work reads", {
	"citySearches.saveCandidates, the places OpenStreetMap found": {
		measure: async (db) => {
			const started = await db.measure("citySearches", "start", db.subjects.adminId, odenseId, "Odense");
			if (isProblem(started.value)) throw new Error(`The search did not start: ${started.value.problem}.`);
			return db.measure("citySearches", "saveCandidates", started.value.id, { places: placesAround(db.subjects.center, 100), server: "overpass", failures: [] });
		},
		budget: 700,
		findsNothing: "it returns nothing",
	},
	"citySearches.addCandidate, a place that is new": {
		measure: (db) => db.measure("citySearches", "addCandidate", db.subjects.candidateIds.newPlace, foundAddress),
		budget: 60,
	},
	"citySearches.addCandidate, a place that already is a Restaurant": {
		measure: (db) => db.measure("citySearches", "addCandidate", db.subjects.candidateIds.knownPlace, foundAddress),
		budget: 15,
	},
	"citySearches.retryCandidateLater": {
		measure: (db) => db.measure("citySearches", "retryCandidateLater", db.subjects.candidateIds.failingPlace, new Date(), "Nominatim did not answer"),
		budget: 20,
		findsNothing: "it returns nothing",
	},
	"suggestionQueue.finish, a new Restaurant": {
		measure: (db) =>
			db.measure("suggestionQueue", "finish", db.subjects.queuedSuggestionIds[0]!, { name: "New Kebab", latitude: 56.1, longitude: 10.2, googleMapsId: "0x1:0x2" }, foundAddress),
		budget: 30,
	},
	"suggestionQueue.finish, a Restaurant that exists": {
		measure: (db) =>
			db.measure("suggestionQueue", "finish", db.subjects.queuedSuggestionIds[1]!, { name: "funen kebab 0", ...db.subjects.center, googleMapsId: "0x3:0x4" }, foundAddress),
		budget: 25,
	},
});

const review = { rating: 8, description: "Crisp." };

describeCalls("the rows each write to the database reads", {
	"history.record, after every page a User opens": {
		measure: (db) =>
			db.measure("history", "record", {
				sessionId: db.subjects.sessionId,
				requestedAt: new Date(),
				method: "GET",
				route: "/feed",
				path: "/feed",
				action: null,
				status: 200,
				prefetched: false,
			}),
		budget: 5,
		findsNothing: "it returns nothing",
	},
	"sessions.setActionData": {
		measure: (db) => db.measure("sessions", "setActionData", db.subjects.sessionId, { name: "reviews.like", target: db.subjects.reviewId }),
		budget: 5,
		findsNothing: "it returns nothing",
	},
	"sessions.setTheme": {
		measure: (db) => db.measure("sessions", "setTheme", db.subjects.sessionId, "dark"),
		budget: 5,
		findsNothing: "it returns nothing",
	},
	"notifications.show, which marks them read": {
		measure: (db) => db.measure("notifications", "show", db.subjects.viewerId, page),
		budget: 90,
	},
	"reviews.create": {
		measure: (db) => db.measure("reviews", "create", db.subjects.viewerId, db.subjects.restaurantId, review, []),
		budget: 450,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
	"reviews.update": {
		measure: (db) => db.measure("reviews", "update", db.subjects.authorId, db.subjects.reviewId, { ...review, addPictures: [] }),
		budget: 450,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
	"reviews.removePicture": {
		measure: (db) => db.measure("reviews", "removePicture", db.subjects.authorId, db.subjects.reviewId, 1),
		budget: 40,
	},
	"reviews.like": {
		measure: (db) => db.measure("reviews", "like", db.subjects.viewerId, db.subjects.privateReviewId),
		budget: 40,
	},
	"reviews.unlike": {
		measure: (db) => db.measure("reviews", "unlike", db.subjects.viewerId, db.subjects.privateReviewId),
		budget: 40,
	},
	"reviews.delete": {
		measure: (db) => db.measure("reviews", "delete", db.subjects.friendId, db.subjects.friendReviewId),
		budget: 450,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
	"collections.add": {
		measure: (db) => db.measure("collections", "add", db.subjects.authorId, db.subjects.restaurantId, "favorites"),
		budget: 10,
	},
	"collections.remove": {
		measure: (db) => db.measure("collections", "remove", db.subjects.authorId, db.subjects.restaurantId, "favorites"),
		budget: 10,
		findsNothing: "it returns nothing",
	},
	"follows.follow, a private Profile": {
		measure: (db) => db.measure("follows", "follow", db.subjects.authorId, "hidden"),
		budget: 20,
	},
	"follows.approveRequest": {
		measure: (db) => db.measure("follows", "approveRequest", db.subjects.privateId, "author"),
		budget: 30,
	},
	"follows.removeFollower": {
		measure: (db) => db.measure("follows", "removeFollower", db.subjects.privateId, "author"),
		budget: 30,
	},
	"follows.unfollow": {
		measure: (db) => db.measure("follows", "unfollow", db.subjects.viewerId, "friend_1"),
		budget: 70,
	},
	"users.updateProfile": {
		measure: (db) => db.measure("users", "updateProfile", db.subjects.viewerId, "viewer", { fullname: "Viewer", username: "viewer", pronoun: null, bio: "Kebab." }),
		budget: 10,
	},
	"users.setLocation": {
		measure: (db) => db.measure("users", "setLocation", db.subjects.viewerId, "viewer", db.subjects.center),
		budget: 10,
	},
	"users.setNotificationPreferences": {
		measure: (db) =>
			db.measure("users", "setNotificationPreferences", db.subjects.viewerId, "viewer", {
				followNotifications: true,
				likeNotifications: false,
				suggestionNotifications: true,
			}),
		budget: 10,
	},
	"users.setPrivacy": {
		measure: (db) => db.measure("users", "setPrivacy", db.subjects.authorId, "author", true),
		budget: 100,
	},
	"restaurants.decide": {
		measure: (db) => db.measure("restaurants", "decide", db.subjects.adminId, db.subjects.pendingRestaurantId, "approved"),
		budget: 60,
	},
	"users.setRole": {
		measure: (db) => db.measure("users", "setRole", db.subjects.adminId, "author", "admin"),
		budget: 10,
	},
	"users.ban": {
		measure: (db) => db.measure("users", "ban", db.subjects.adminId, "friend_2"),
		budget: 700,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
	"users.unban": {
		measure: (db) => db.measure("users", "unban", db.subjects.adminId, "friend_2"),
		budget: 700,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
	"users.signOutEverywhere": {
		measure: (db) => db.measure("users", "signOutEverywhere", db.subjects.viewerId, "viewer"),
		budget: 120,
	},
	"suggestionQueue.queue": {
		measure: (db) => db.measure("suggestionQueue", "queue", db.subjects.authorId, "https://maps.app.goo.gl/new"),
		budget: 15,
	},
	"cities.requestUpdate": {
		measure: (db) => db.measure("cities", "requestUpdate", db.subjects.adminId),
		budget: 20,
	},
	"citySearches.retry, of the places that wait to look up their address": {
		measure: async (db) => {
			await db.measure("citySearches", "retryCandidateLater", db.subjects.candidateIds.failingPlace, new Date(), "Nominatim did not answer");
			return db.measure("citySearches", "retry", db.subjects.adminId, db.subjects.addingSearchId);
		},
		budget: 20,
	},
	"citySuggestions.suggest": {
		measure: (db) => db.measure("citySuggestions", "suggest", db.subjects.authorId, db.subjects.odderId, "Odder"),
		budget: 20,
	},
	"citySuggestions.decide, to accept": {
		measure: (db) => db.measure("citySuggestions", "decide", db.subjects.adminId, db.subjects.citySuggestionIds.toAccept, "accepted"),
		budget: 20,
	},
	"citySuggestions.decide, to decline": {
		measure: (db) => db.measure("citySuggestions", "decide", db.subjects.adminId, db.subjects.citySuggestionIds.toDecline, "declined"),
		budget: 20,
	},
	"citySearches.start": {
		measure: (db) => db.measure("citySearches", "start", db.subjects.adminId, odenseId, "Odense"),
		budget: 20,
	},
	"accounts.signIn, with a new account": {
		measure: (db) =>
			db.measure("accounts", "signIn", { providerId: "google", accountId: "new-account", fullname: "New Person", email: "new@example.com", emailVerified: true }),
		budget: 30,
	},
	"users.delete": {
		measure: (db) => db.measure("users", "delete", db.subjects.friendId, "friend_0"),
		budget: 450,
		limitedBy: "it refreshes the map cells of its restaurants, reading at most 4 finer cells at each zoom",
	},
});
