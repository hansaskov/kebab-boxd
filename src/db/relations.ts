import { defineRelations } from "drizzle-orm";
import * as s from "@src/db/schema";

export const relations = defineRelations(s, (r) => ({
  users: {
    sessions: r.many.sessions(),
    accounts: r.many.accounts(),
    reviews: r.many.reviews(),
    following: r.many.followers({
      from: r.users.id,
      to: r.followers.followerId,
    }),
    followers: r.many.followers({
      from: r.users.id,
      to: r.followers.followingId,
    }),
    sentFollowRequests: r.many.followRequests({
      from: r.users.id,
      to: r.followRequests.followerId,
    }),
    receivedFollowRequests: r.many.followRequests({
      from: r.users.id,
      to: r.followRequests.followingId,
    }),
    favorites: r.many.favorites(),
    bucketList: r.many.bucketList(),
    likes: r.many.likes(),
    suggestions: r.many.restaurants({
      from: r.users.id,
      to: r.restaurants.suggestedBy,
    }),
    profilePicture: r.one.pictures({
      from: r.users.profilePictureId,
      to: r.pictures.id,
    }),
    notifications: r.many.notifications({
      from: r.users.id,
      to: r.notifications.recipientId,
    }),
    queuedSuggestions: r.many.suggestionQueue(),
    citySearches: r.many.citySearches(),
    citySuggestions: r.many.citySuggestions(),
    cityListUpdates: r.many.cityListUpdates(),
  },

  restaurants: {
    reviews: r.many.reviews(),
    favorites: r.many.favorites(),
    bucketList: r.many.bucketList(),
    location: r.one.locations({
      from: r.restaurants.locationId,
      to: r.locations.id,
      optional: false,
    }),
    suggester: r.one.users({
      from: r.restaurants.suggestedBy,
      to: r.users.id,
    }),
    citySearch: r.one.citySearches({
      from: r.restaurants.citySearchId,
      to: r.citySearches.id,
    }),
  },

  locations: {
    restaurant: r.one.restaurants({
      from: r.locations.id,
      to: r.restaurants.locationId,
    }),
  },

  reviews: {
    author: r.one.users({
      from: r.reviews.authorId,
      to: r.users.id,
      optional: false,
    }),
    restaurant: r.one.restaurants({
      from: r.reviews.restaurantId,
      to: r.restaurants.id,
      optional: false,
    }),
    pictures: r.many.pictures({
      from: r.reviews.id.through(r.reviewPictures.reviewId),
      to: r.pictures.id.through(r.reviewPictures.pictureId),
    }),
    likes: r.many.likes(),
  },

  sessions: {
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
      optional: false,
    }),
    history: r.many.history(),
  },

  history: {
    session: r.one.sessions({
      from: r.history.sessionId,
      to: r.sessions.id,
      optional: false,
    }),
  },

  accounts: {
    user: r.one.users({
      from: r.accounts.userId,
      to: r.users.id,
      optional: false,
    }),
  },

  followers: {
    follower: r.one.users({
      from: r.followers.followerId,
      to: r.users.id,
      optional: false,
    }),
    following: r.one.users({
      from: r.followers.followingId,
      to: r.users.id,
      optional: false,
    }),
  },

  followRequests: {
    follower: r.one.users({
      from: r.followRequests.followerId,
      to: r.users.id,
      optional: false,
    }),
    following: r.one.users({
      from: r.followRequests.followingId,
      to: r.users.id,
      optional: false,
    }),
  },

  favorites: {
    user: r.one.users({
      from: r.favorites.userId,
      to: r.users.id,
      optional: false,
    }),
    restaurant: r.one.restaurants({
      from: r.favorites.restaurantId,
      to: r.restaurants.id,
      optional: false,
    }),
  },

  bucketList: {
    user: r.one.users({
      from: r.bucketList.userId,
      to: r.users.id,
      optional: false,
    }),
    restaurant: r.one.restaurants({
      from: r.bucketList.restaurantId,
      to: r.restaurants.id,
      optional: false,
    }),
  },

  likes: {
    user: r.one.users({
      from: r.likes.userId,
      to: r.users.id,
      optional: false,
    }),
    review: r.one.reviews({
      from: r.likes.reviewId,
      to: r.reviews.id,
      optional: false,
    }),
  },

  suggestionQueue: {
    user: r.one.users({
      from: r.suggestionQueue.userId,
      to: r.users.id,
      optional: false,
    }),
    duplicate: r.one.restaurants({
      from: r.suggestionQueue.duplicateId,
      to: r.restaurants.id,
    }),
  },

  citySearches: {
    starter: r.one.users({
      from: r.citySearches.startedBy,
      to: r.users.id,
    }),
    restaurants: r.many.restaurants(),
    candidates: r.many.citySearchCandidates(),
    events: r.many.citySearchEvents(),
  },

  citySearchEvents: {
    citySearch: r.one.citySearches({
      from: r.citySearchEvents.citySearchId,
      to: r.citySearches.id,
      optional: false,
    }),
  },

  citySearchCandidates: {
    citySearch: r.one.citySearches({
      from: r.citySearchCandidates.citySearchId,
      to: r.citySearches.id,
      optional: false,
    }),
  },

  citySuggestions: {
    suggester: r.one.users({
      from: r.citySuggestions.suggestedBy,
      to: r.users.id,
      optional: false,
    }),
    citySearch: r.one.citySearches({
      from: r.citySuggestions.citySearchId,
      to: r.citySearches.id,
    }),
  },

  addedCities: {
    citySearch: r.one.citySearches({
      from: r.addedCities.citySearchId,
      to: r.citySearches.id,
      optional: false,
    }),
  },

  cityListUpdates: {
    requester: r.one.users({
      from: r.cityListUpdates.requestedBy,
      to: r.users.id,
    }),
  },

  notifications: {
    recipient: r.one.users({
      from: r.notifications.recipientId,
      to: r.users.id,
      optional: false,
    }),
    actor: r.one.users({
      from: r.notifications.actorId,
      to: r.users.id,
    }),
    review: r.one.reviews({
      from: r.notifications.reviewId,
      to: r.reviews.id,
    }),
    restaurant: r.one.restaurants({
      from: r.notifications.restaurantId,
      to: r.restaurants.id,
    }),
    citySearch: r.one.citySearches({
      from: r.notifications.citySearchId,
      to: r.citySearches.id,
    }),
  },
}));
