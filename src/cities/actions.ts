import { defineAction } from "astro:actions";
import { z } from "astro/zod";
import { orThrow, requireSession } from "@src/actions/authorize";
import { idSchema } from "@src/actions/schemas";

export const cityTargetSchema = z.object({
	cityId: idSchema,
	cityName: z.string().trim().min(1).max(200),
});

export const cityActions = {
	suggest: defineAction({
		accept: "form",
		input: cityTargetSchema,
		handler: async ({ cityId, cityName }, { locals }) => {
			const { db } = locals;
			const { user } = await requireSession(locals);
			orThrow(await db.load(db.citySuggestions.suggest(user.id, cityId, cityName)));
		},
	}),
};
