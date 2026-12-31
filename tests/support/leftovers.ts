import { teamRemoval } from './dristi'
import { sql } from './sql'

const tag = '[0-9a-f]{10}'
const old = `now() - interval '30 minutes'`

/** A test run that is killed cannot clean up. The next one removes its made-up rows, found by their tag. */
export default function removeLeftovers() {
  sql(`begin;
    create temp table old_events on commit drop as
      select id from public.events where slug ~ '(^jobs|-)${tag}(-|$)' and created_at < ${old};
    create temp table old_places on commit drop as
      select id from public.registrations where event_id in (select id from old_events);
    delete from public.registrations where id in (select id from old_places);
    delete from private.jobs where created_at < ${old}
      and (idempotency_key ~ '^jobs${tag}/' or payload ->> 'registration' in (select id::text from old_places)
        or (kind = 'email.invitation' and payload ->> 'letter' in
          (select id::text from private.contact_letters where event_id in (select id from old_events))));

    create temp table old_teams on commit drop as select id from public.teams
      where event_id in (select id from old_events) or (name ~ ' ${tag}$' and created_at < ${old});
    create temp table old_challenges on commit drop as select id from public.challenges
      where event_id in (select id from old_events) or (slug ~ '-${tag}$' and updated_at < ${old});
    delete from public.matches where event_id in (select id from old_events);
    ${teamRemoval('select id from old_teams', 'select id from old_challenges')}
    delete from private.webhook_events where delivery_id ~ '^jobs${tag}' and received_at < ${old};
    delete from public.events where id in (select id from old_events);

    delete from public.posts where slug ~ '-${tag}$' and created_at < ${old};
    delete from public.pages where slug ~ '-${tag}$' and updated_at < ${old};
    delete from public.notices where title ~ '-${tag}$' and updated_at < ${old};
    delete from public.albums where slug ~ '-${tag}$' and updated_at < ${old};
    delete from public.club_years where updated_at < ${old}
      and id in (select year_id from public.year_members where title ~ '^(shown|draft)-${tag}$');
    delete from public.people where name ~ '^zq${tag} ' and updated_at < ${old};
    delete from public.media where alt ~ '-${tag}$' and created_at < ${old};

    delete from public.messages where email ~ '@jobs${tag}[.]example[.]test$' and created_at < ${old};
    delete from private.contacts where email ~ '@jobs${tag}[.]example[.]test$' and created_at < ${old};
    delete from public.join_requests where email ~ '@jobs${tag}[.]example[.]test$' and created_at < ${old};
    delete from public.join_waiting_list where email ~ '@jobs${tag}[.]example[.]test$' and created_at < ${old};

    create temp table old_accounts on commit drop as
      select id from auth.users where email ~ '^test-${tag}@example[.]test$' and created_at < ${old}
      except select author from public.posts
      except select owner from public.media
      except select assigned_to from public.messages;
    -- The database refuses to lose its last admin and any line of Activity, also made-up ones.
    set local session_replication_role = replica;
    delete from public.staff_accounts where user_id in (select id from old_accounts);
    delete from private.activity where actor in (select id from old_accounts);
    set local session_replication_role = origin;
    delete from auth.users where id in (select id from old_accounts);

    -- A run that was killed can leave a switch off. Nobody holds the lock of borrowSettings then.
    update public.site_settings set registration_on = true, flags_on = true, certificates_on = true, forms_on = true
      where not (registration_on and flags_on and certificates_on and forms_on)
        and pg_try_advisory_xact_lock(hashtext('tests: settings'));
    commit;`)
}
