import { defineAction } from "astro:actions";
import { z } from "astro/zod";
import { orThrow, requireSession, targetUserSchema } from "@src/actions/authorize";
import { roles } from "@src/users/users";
import { idSchema } from "@src/actions/schemas";
import { adminUserHref } from "@src/hrefs";
import { cityTargetSchema } from "@src/cities/actions";
import { citySuggestionDecisions } from "@src/cities/city-suggestions";

export const restaurantDecisionSchema = z.object({
  restaurantId: idSchema,
  status: z.enum(["approved", "rejected"]),
});

export const citySuggestionDecisionSchema = z.object({
  citySuggestionId: idSchema,
  decision: z.enum(citySuggestionDecisions),
});

export const citySearchTargetSchema = z.object({
  citySearchId: idSchema,
});

export const changeUserRoleSchema = targetUserSchema.extend({
  role: z.enum(roles),
});

function banAction(write: "ban" | "unban") {
  return defineAction({
    accept: "form",
    input: targetUserSchema,
    handler: async ({ username }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      const user = orThrow(await db.load(db.users[write](actor.id, username)));
      return { redirect: adminUserHref(user.username) };
    },
  });
}

export const adminActions = {
  decideRestaurant: defineAction({
    accept: "form",
    input: restaurantDecisionSchema,
    handler: async ({ restaurantId, status }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      orThrow(await db.load(db.restaurants.decide(actor.id, restaurantId, status)));
    },
  }),
  startCitySearch: defineAction({
    accept: "form",
    input: cityTargetSchema,
    handler: async ({ cityId, cityName }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      orThrow(await db.load(db.citySearches.start(actor.id, cityId, cityName)));
    },
  }),
  decideCitySuggestion: defineAction({
    accept: "form",
    input: citySuggestionDecisionSchema,
    handler: async ({ citySuggestionId, decision }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      orThrow(await db.load(db.citySuggestions.decide(actor.id, citySuggestionId, decision)));
      return decision;
    },
  }),
  retryCitySearch: defineAction({
    accept: "form",
    input: citySearchTargetSchema,
    handler: async ({ citySearchId }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      orThrow(await db.load(db.citySearches.retry(actor.id, citySearchId)));
    },
  }),
  updateCityList: defineAction({
    accept: "form",
    handler: async (_input, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      orThrow(await db.load(db.cities.requestUpdate(actor.id)));
    },
  }),
  banUser: banAction("ban"),
  unbanUser: banAction("unban"),
  changeUserRole: defineAction({
    accept: "form",
    input: changeUserRoleSchema,
    handler: async ({ username, role }, { locals }) => {
      const { db } = locals;
      const { user: actor } = await requireSession(locals);
      const user = orThrow(await db.load(db.users.setRole(actor.id, username, role)));
      return { redirect: adminUserHref(user.username) };
    },
  }),
};
