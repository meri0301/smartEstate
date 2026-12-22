-- Districts as part of a buyer's saved preferences.
--
-- The picks form asks for budget, rooms, districts and what matters most; the
-- profile could hold all of them but this one, so saving would have quietly
-- dropped an answer. Slugs rather than ids, because that is what the
-- recommender takes and what every URL already carries.
ALTER TABLE "profiles" ADD COLUMN "preferred_districts" TEXT[] DEFAULT ARRAY[]::TEXT[];
