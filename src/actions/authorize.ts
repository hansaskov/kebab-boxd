import { ActionError } from "astro:actions";
import { z } from "astro/zod";
import { can, resourceOf, type Permission, type ResourceName, type Subject } from "@src/auth/permissions";
import { isProblem, type Problem } from "@src/db/problem";
import { maxQueuedPerUser } from "@src/restaurants/suggestion-queue";
import { maxWaitingCitySuggestionsPerUser } from "@src/cities/city-suggestions";
import { pictureFormatNames } from "@src/pictures/store";
import { maxPicturesPerReview } from "@src/reviews/reviews";
import { usernameSchema } from "@src/actions/schemas";

type ErrorCode = ConstructorParameters<typeof ActionError>[0]["code"];

export const targetUserSchema = z.object({
  username: usernameSchema,
});

const forbidden: Record<Permission, string> = {
  "user:view-profile": "You cannot see this profile.",
  "user:view-reviews": "Only the followers of this user can see their reviews.",
  "user:view-hidden-reviews": "You cannot see the hidden reviews of this user.",
  "user:view-follow-requests": "You cannot see the follow requests of this user.",
  "user:follow": "You cannot follow this user.",
  "user:unfollow": "You cannot unfollow this user.",
  "user:approve-follow-request": "You cannot approve the request of this user.",
  "user:remove-follower": "You cannot remove this follower.",
  "user:edit-settings": "You cannot change the settings of this account.",
  "user:edit-location": "Only the owner of this account can see or change its location.",
  "user:manage-sessions": "You cannot manage the devices of this account.",
  "user:export-data": "You cannot download the data of this account.",
  "user:delete-account": "You cannot delete this account.",
  "user:ban": "You cannot ban or unban this user.",
  "user:change-role": "You cannot change the role of this user.",
  "review:view": "You cannot see this review.",
  "review:edit": "You cannot change this review.",
  "review:delete": "You cannot delete this review.",
  "review:like": "You cannot like this review.",
  "review:unlike": "You cannot unlike this review.",
  "restaurant:view": "You cannot see this restaurant.",
  "restaurant:review": "You can only review a restaurant after an admin approves it.",
  "restaurant:collect": "You can only save a restaurant after an admin approves it.",
  "restaurant:moderate": "You cannot approve or reject restaurants.",
  "restaurant:suggest": "You cannot suggest restaurants.",
  "admin-console:view": "You cannot open the admin console.",
  "city-search:start": "You cannot search cities for restaurants.",
  "city-list:update": "You cannot update the city list.",
  "city:suggest": "You cannot suggest cities.",
  "city-suggestion:decide": "You cannot accept or decline suggested cities.",
};

const notFound: Record<ResourceName, string> = {
  user: "The user does not exist.",
  review: "The review does not exist.",
  restaurant: "The restaurant does not exist.",
};

const problems: Record<Exclude<Problem["problem"], "not-found" | "forbidden">, [ErrorCode, string]> = {
  "invalid-picture": ["BAD_REQUEST", `A file is not a picture. Use ${pictureFormatNames}.`],
  "too-many-pictures": ["BAD_REQUEST", `A review can have at most ${maxPicturesPerReview} pictures.`],
  "username-taken": ["CONFLICT", "Username is already taken."],
  "queue-full": ["TOO_MANY_REQUESTS", `You have ${maxQueuedPerUser} links waiting. Suggest more when they are done.`],
  "account-gone": ["UNAUTHORIZED", "Your account no longer exists."],
  "city-not-found": ["NOT_FOUND", "The city is no longer in the city list. Search for it again."],
  "city-search-running": ["CONFLICT", "The restaurants of this city are already being searched for."],
  "city-search-not-found": ["NOT_FOUND", "The search does not exist."],
  "city-search-finished": ["CONFLICT", "The search is done. Start a new one to search the city again."],
  "city-searched": ["CONFLICT", "The restaurants of this city are already on Kebab Boxd."],
  "city-suggested": ["CONFLICT", "This city is already suggested."],
  "city-suggestions-full": ["TOO_MANY_REQUESTS", `You have ${maxWaitingCitySuggestionsPerUser} cities waiting. Suggest more when an admin has looked at them.`],
  "city-suggestion-not-found": ["NOT_FOUND", "The suggestion is gone. An admin may have accepted or declined it."],
};

function toActionError(result: Problem) {
  if ("permission" in result) {
    return result.problem === "not-found"
      ? new ActionError({ code: "NOT_FOUND", message: notFound[resourceOf(result.permission)] })
      : new ActionError({ code: "FORBIDDEN", message: forbidden[result.permission] });
  }
  const [code, message] = problems[result.problem];
  return new ActionError({ code, message });
}

export function orThrow<T>(result: T): Exclude<T, Problem> {
  if (isProblem(result)) throw toActionError(result);
  return result as Exclude<T, Problem>;
}

export async function requireSession(locals: App.Locals) {
  const session = await locals.session();
  if (!session) {
    throw new ActionError({ code: "UNAUTHORIZED", message: "You must be signed in." });
  }
  return session;
}

export function requirePermission(subject: Subject, permission: "restaurant:suggest") {
  if (!can(subject, permission)) throw new ActionError({ code: "FORBIDDEN", message: forbidden[permission] });
}
