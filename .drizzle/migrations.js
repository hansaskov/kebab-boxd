import m0000 from './20261023083050_init/migration.sql';
import m0001 from './20261023175234_restaurant_browsing/migration.sql';
import m0002 from './20261023183038_history_id/migration.sql';
import m0003 from './20261023184653_notifications/migration.sql';
import m0004 from './20261027195821_suggestion_queue/migration.sql';
import m0005 from './20261104200248_city_search/migration.sql';
import m0006 from './20261104205600_city_search_log/migration.sql';
import m0007 from './20261105145334_private_profiles/migration.sql';
import m0008 from './20261109141655_user_review_stats/migration.sql';
import m0009 from './20261110212656_approve_city_search_restaurants/migration.sql';
import m0010 from './20261121070254_counts/migration.sql';
import m0011 from './20261121070458_expiry_and_retry_indexes/migration.sql';
import m0012 from './20261121070653_text_search/migration.sql';
import m0013 from './20261121071208_map_cells/migration.sql';
import m0014 from './20261121103953_city_suggestions/migration.sql';
import m0015 from './20261121162104_added_cities/migration.sql';
import m0016 from './20261121164322_apostrophe_free_search/migration.sql';

  export default {
    migrations: {
      "20261023083050_init": m0000,
"20261023175234_restaurant_browsing": m0001,
"20261023183038_history_id": m0002,
"20261023184653_notifications": m0003,
"20261027195821_suggestion_queue": m0004,
"20261104200248_city_search": m0005,
"20261104205600_city_search_log": m0006,
"20261105145334_private_profiles": m0007,
"20261109141655_user_review_stats": m0008,
"20261110212656_approve_city_search_restaurants": m0009,
"20261121070254_counts": m0010,
"20261121070458_expiry_and_retry_indexes": m0011,
"20261121070653_text_search": m0012,
"20261121071208_map_cells": m0013,
"20261121103953_city_suggestions": m0014,
"20261121162104_added_cities": m0015,
"20261121164322_apostrophe_free_search": m0016
}
  }
  