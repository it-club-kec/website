import { sql } from './sql'

/** Removes the posts of one test run, and the emails about them that wait in the queue. */
export const removePosts = (run: string) =>
  sql(`delete from private.jobs j using public.posts p where p.slug like '%-${run}'
      and (j.payload ->> 'post' = p.id::text or j.payload ->> 'review' in
        (select r.id::text from public.post_reviews r where r.post_id = p.id));
    delete from public.redirects where from_path like '%-${run}' or to_path like '%-${run}';
    delete from public.posts where slug like '%-${run}'`)
