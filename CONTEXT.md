# Kebab-Boxd

A Letterboxd-style social app where users review kebab restaurants, follow each other, and track places they love or want to visit.

## Language

**Restaurant**:
A kebab-serving establishment that users review, rate, favorite, and add to their bucket list. Entered by a user suggesting it, which makes it pending until an Admin approves or rejects it, or by a CitySearch finding it, which approves it at once. An Admin may reject an approved Restaurant later. The canonical reviewed subject of the app.
_Avoid_: Kebab, KebabShop, Place, Venue

**Suggest**:
The action of a user proposing a new Restaurant that does not yet exist in the database, by sending a Google Maps link to it. The link waits in the SuggestionQueue until the server reads the name, position and GoogleMapsId from it and the address from OpenStreetMap; then it becomes a Restaurant with Status:pending, which an admin must approve or reject. A suggestion with the same GoogleMapsId as an approved or pending Restaurant, or the same name, ignoring letter case, within 150 m of one, is a duplicate and does not become a Restaurant. A rejected Restaurant may be suggested again.
_Avoid_: Propose, Request, Submit

**SuggestionQueue**:
The Google Maps links users have suggested that have not become Restaurants. A user may have 5 links waiting at a time. A link is tried up to 5 times while Google or OpenStreetMap cannot be reached. A link that becomes a Restaurant leaves the queue; one that is a duplicate, does not point to a place, or could not be read stays for 30 days so the user can see why.
_Avoid_: Jobs, Imports, Backlog

**City**:
A populated place on the CityList, with its name, region, country, coordinates and population. A CitySearch looks for Restaurants around one. The search of the site lists the Cities whose name starts with it before the Restaurants and Users it finds, and each leads to its map. A search of three letters or more finds the Restaurants whose name or City holds each of its words, and the Users whose name or Username holds each of them, in any order, without regard to letter case, accents or apostrophes, so `jays doner` finds Jay´s Döner. A word of one or two letters is kept with the word after it, or, at the end, with the word before it, so `grill 50` does not find Grill 51. A shorter search finds those whose name starts with it.
_Avoid_: Town, Municipality, Place

**CityList**:
The cities with at least 1,000 people, about 170,000 of them, from GeoNames. Empty until an Admin downloads it, and replaced only when an Admin updates it, all at once. A city is found by the start of its name, without regard to letter case or accents, so `zurich` finds Zürich; the most populous cities come first.
_Avoid_: Cities table, Gazetteer

**CitySearch**:
An Admin's request to find the kebab Restaurants of a City in OpenStreetMap. It looks for fast food places and restaurants whose cuisine or name says kebab, döner, shawarma, gyros or the like, within a circle around the City that grows with its population. Each place it finds becomes a Restaurant with Status:approved, without a User who suggested it, unless it already is a Restaurant: one with the same OpenStreetMap id, or the same name, ignoring letter case, within 150 m, whatever its status. So a Restaurant an Admin rejected is not found again. Only one CitySearch for a City runs at a time. It asks the public Overpass servers in turn until one answers, and tries again later, up to 5 times, when none does. Its log tells the Admins each server it asked and what it answered, and each place it could not look up. An Admin may try a CitySearch again at once, while it waits or after it failed. When it is done, the Admin who started it is notified, and is led to the Restaurants it found, to reject each that does not serve kebab.
_Avoid_: Import, Crawl, Scan

**CitySuggestion**:
A User's request that an Admin search a City on the CityList for its Restaurants. It waits until an Admin accepts it, which starts a CitySearch of the City, or joins the one that runs, or declines it, which removes it, so the City may be suggested again. A CitySearch an Admin starts for a City accepts the CitySuggestion that waits for it. A City is suggested once while it waits, and not while a CitySearch of it runs or after one has finished. A User may have 5 CitySuggestions waiting at a time. An accepted CitySuggestion stays with its User, who is led to the City on the map. The Suggestions of a User show Restaurants and Cities under one heading, and a map of a City without Restaurants leads to them.
_Avoid_: CityRequest, Wish

**AddedCity**:
A City a CitySearch has finished for, once however many have. Everyone sees the list of AddedCities, the most populous first, each with the number of approved Restaurants its latest CitySearch found, and leading to its map. The admin console counts them beside the waiting CitySuggestions and the CityList.
_Avoid_: Covered city, Searched city

**GoogleMapsId**:
The id of a place in a Google Maps link, such as `0x464cdf40a60240ff:0x42ef3a5ea295d42e`.
_Avoid_: PlaceId, CID

**Review**:
A user's written verdict on a Restaurant, tied to one experience or visit, with up to 4 Pictures. A user may write unlimited Reviews for a Restaurant, but only their 3 most recent (the ReviewWindow) are publicly visible and count toward RatingAvg. Only the author can edit a Review; the author or an Admin can delete it. A Review is listed (in Feeds, on its Restaurant and to Like) when it is in the ReviewWindow, its Restaurant is approved, and its author is not banned. The listed Reviews of a PrivateProfile are listed only to their author and the author's Followers.
_Avoid_: Post, Entry, Diary

**ReviewWindow**:
The 3 most recent Reviews a user has written for a given Restaurant. Only Reviews within this window contribute to the Restaurant's RatingAvg and appear to other users. Older Reviews persist but are not publicly surfaced.
_Avoid_: ReviewLimit, VisitCap, ReviewCap

**Rating**:
An integer 2–10 stored on a Review, representing the user's star rating for that visit. Divided by 2 for display (1.0–5.0 stars in 0.5 increments). No 0.5-star rating is possible; the minimum stored value is 2 (1 star displayed).
_Avoid_: Score, Grade, Stars

**RatingAvg**:
The user-weighted average rating cached on a Restaurant. For each user who has reviewed the Restaurant, their Ratings within the ReviewWindow are averaged first into a per-user average; then those per-user averages are averaged to produce the final score. This ensures every user's opinion counts equally, regardless of how many reviews they've written. The Reviews of banned users do not count until the ban is lifted.
_Avoid_: MeanRating, AverageScore, aggregateRating

**Favorites**:
A user's collection of Restaurants they love and have visited. Kept separate from BucketList despite identical structure, since the semantics differ (visited vs not visited) and may diverge in functionality over time.
_Avoid_: Bookmark, Saved, Starred

**BucketList**:
A user's collection of Restaurants they want to visit. Kept separate from Favorites; may gain priority or planned-visit-date fields in the future.
_Avoid_: WishList, WantToGo, Queue

**Follow**:
A directed relationship between two users: a Follower follows a Following. The Follower sees the Following's Reviews in their Feed. Self-follow is prevented. A User with a PrivateProfile is not followed at once: a FollowRequest asks them first. Either side can end a Follow: the Follower unfollows, or the Following removes the Follower.
_Avoid_: Subscribe, Friend, Buddy

**FollowRequest**:
A User's request to follow a User with a PrivateProfile. It waits until that User approves it, which makes it a Follow, or declines it, which removes it. The User who asked can take it back. When the Profile becomes public, every FollowRequest that waits for it is approved. A FollowRequest from a banned User is hidden until the ban is lifted.
_Avoid_: Invite, Pending follow

**Feed**:
The chronological timeline of listed Reviews from users the current user Follows. The user's personal stream of social activity. A second Feed, Everyone, shows the listed Reviews of all users. A Visitor follows no one, so they see only Everyone.
_Avoid_: Timeline, Wall, Stream

**Like**:
A social signal from one user on another user's listed Review. Counted in LikeCount on the Review. Does not affect Restaurant ratings.
_Avoid_: Upvote, ThumbsUp, Heart

**User**:
A person with a Kebab-Boxd account. Signs in through one or more Accounts. Has a profile (picture, bio, pronouns) and optional coordinates for the nearby-Restaurants feature. May have the Admin role. Only a User can change anything: write, like, follow, save or suggest.
_Avoid_: Member, Account, Person

**Visitor**:
A person who is not signed in. A Visitor reads what is public: approved Restaurants, the listed Reviews of public Profiles, Profiles and the Everyone Feed. Each change a User could make asks them to sign in, tells them why, and brings them back to the page they were on. What a Visitor reads may be up to two minutes old, so a Review deleted or a Profile made private may still show to them for that long.
_Avoid_: Guest, Anonymous, Logged-out user

**Profile**:
The public page of a User, which Visitors see too. Shows their Picture, name, Username, pronouns, bio and Follow counts, and lists their public Reviews, Favorites and BucketList. On their own Profile, a User also sees their Reviews that are not public, marked as hidden, so it is where they find everything they have written, and the FollowRequests that wait for them. The Profile of a banned User is visible only to Admins.
_Avoid_: Account page, UserPage, Wall

**PrivateProfile**:
A Profile whose User shares their Reviews only with their Followers. Everyone else, Visitors too, sees the rest of the Profile, but not its Reviews, wherever they would be listed. Admins see them on the Profile and on the page of each Review, to decide whether to ban the User, but not in their Feeds. Following such a User takes a FollowRequest. Its Reviews still count toward RatingAvg and ReviewCount, which name no one.
_Avoid_: Locked account, Hidden profile, Protected

**Account**:
One authentication method linked to a User, identified by the Provider and the Provider's stable subject id rather than by email. Holds the Provider's tokens once the app needs them, and the password hash once local sign-in exists. A User may have several.
_Avoid_: Identity, Login, Credential

**Provider**:
An external service that vouches for an Account, named by a stable id such as `google`. Google is the only Provider configured today.
_Avoid_: IdP, OAuth client, Issuer

**Username**:
The unique handle identifying a User. 3–30 characters from `A–Z`, `a–z`, `0–9` and `_`, stored in lowercase, so `KebabKing` and `kebabking` are the same Username. Route names and names that suggest speaking for the site (such as `admin`) are reserved. Used for profile URLs and search. Enforced as unique, ignoring letter case, at the database level.
_Avoid_: Handle, DisplayName, Nickname

**Admin**:
A role on a User. Admins approve or reject Restaurants one at a time, accept or decline CitySuggestions, start CitySearches and update the CityList. Only the Restaurants Users suggest wait for an Admin. Not a separate entity type. An Admin is able to manage all users and content, this entails banning users, suspending reviews, and restaurants. An Admin can give the role to another User or take it away, but cannot change their own role, so there is always at least one Admin. A banned User cannot be given the role or have it taken away until the ban is lifted, and an Admin cannot be banned, so a banned Admin cannot exist. While a stage has no Admin, the User who signs in with its bootstrap email address, verified by the Provider, becomes the first one.
_Avoid_: Moderator, Staff, Manager

**Permission**:
A named operation on a kind of resource, written `resource:operation`, such as `user:edit-settings`. A Policy decides whether a User has a Permission from attributes of the User (such as their id and role) and of the resource (such as the User it belongs to). Every access check names a Permission. No check reads the role directly, so each rule is written once, in `src/auth/permissions.ts`. A Visitor has only the Permissions to view.
_Avoid_: Right, Privilege, Scope, Grant

**Picture**:
A hosted image stored in blob storage (only the URL is in the database). Used for profile pictures, Review pictures, and potentially future picture types. Kept in a single generic table to centralize image logic. Uploads are re-encoded as WebP, which removes their metadata, and the file is removed with the row.
_Avoid_: Image, Photo, Avatar

**Location**:
A structured physical address for a Restaurant: address lines, city, postal code, region, country, plus required latitude/longitude coordinates. Not used for Users, users store coordinates directly on their own record, and only they can see them, not even an Admin. The map starts at the coordinates of the User, which they write in their settings or set to the middle of the map. A Visitor, or a User without coordinates, is first asked to search for a City near them. A search moves the map to a City, and lists above it the approved Restaurants whose name holds the search, the most reviewed first. A search of nothing, or one neither a City nor a Restaurant matches, shows instead of the map that nothing was found, and leads to suggesting a City or a Restaurant. Feeling lucky skips the map and opens the best-rated Restaurant around the City, or, when no City matches, the best-rated Restaurant whose name holds the search, or, without a search, any approved Restaurant; when it finds none, it shows that nothing was found.
_Avoid_: Address, Spot, Place

**Cluster**:
The approved Restaurants close together on the map at its zoom, shown as one marker with their number and named after the best-rated of them, the most reviewed first when several are rated the same, such as "Mangal Express and 4 more". Opening it zooms the map in until all of them are on it. A Restaurant with no other near it is a Cluster of one, shown as a pin that leads to it. At the largest zoom each Restaurant is a Cluster of its own, since a Cluster could not be opened there. A map wider than a part of a City counts the Restaurants in squares a quarter of a Cluster wide, and shows a square when the middle of its Restaurants is on the map, so near the edge a Restaurant may count with a square that is shown or be left out with one that is not.

**MostReviewedOnTheMap**:
The list under the map: the approved Restaurants on the map, the one with the most Reviews first, the newest first when several have as many, 5 to a page. It lists Restaurants, not Clusters. When the map holds many of the Restaurants of the site, it walks the most reviewed of the whole site until it has found a page of those on the map; otherwise it reads each Restaurant on the map, whichever reads fewer rows. Both find the same Restaurants in the same order.
_Avoid_: Nearby list, Results
_Avoid_: Group, Bubble, Marker

**ReviewCount**:
The cached count of total Reviews a Restaurant has received from users who are not banned. A display field only (e.g. "123 reviews"). Does not participate in the RatingAvg calculation, which requires the actual Review data to compute user-weighted averages.

**LikeCount**:
The cached count of Likes a Review has received. A display field updated synchronously with Like creation/deletion.
_Avoid_: LikeAmount, LikeTotal

**Notification**:
A message sent to a User in response to a relevant event: someone Follows them or sends them a FollowRequest, someone approves their FollowRequest, someone Likes their Review, an Admin approves or rejects the Restaurant they suggested, or a CitySearch they started is done. No one is notified of their own action, except of the end of their own CitySearch, which they asked to hear about. Undoing the event removes the Notification: an unfollow, a removed Follower, a FollowRequest taken back, declined or approved, an unlike, or a deleted Review. A new decision on the same Restaurant replaces the earlier Notification. A Notification is unread until its User sees it in their list of Notifications. The list shows it as new that one time and marks it read. A Notification on a page of the list the User has not opened stays unread. While the User who caused it is banned, a Notification is hidden. Each User can turn off each kind (follows with FollowRequests, likes, suggestions) but the end of a CitySearch. This stops new Notifications of that kind and keeps the existing ones.
_Avoid_: Alert, Update, Ping
