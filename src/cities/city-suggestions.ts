export const maxWaitingCitySuggestionsPerUser = 5;

export const citySuggestionDecisions = ["accepted", "declined"] as const;
export type CitySuggestionDecision = (typeof citySuggestionDecisions)[number];

export type CityProgress = "suggested" | "searching" | "searched";
