import { plural } from "@src/plural";

export const restaurantSorts = ["top-rated", "popular", "newest"] as const;
export type RestaurantSort = (typeof restaurantSorts)[number];

export function withCityAndReviews<Restaurant extends { reviewCount: number; location: { city: string | null } }>(restaurants: Restaurant[]) {
	return restaurants.map((restaurant) => ({ ...restaurant, details: [restaurant.location.city, plural(restaurant.reviewCount, "review")] }));
}
