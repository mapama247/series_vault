-- "Caught up": every aired episode watched, but the series is still running.
-- The app moves series between Watching, Caught up and Completed from TMDB's status.
alter type public.series_status add value if not exists 'caught_up' after 'watching';
