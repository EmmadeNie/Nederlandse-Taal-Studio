-- Videos as content items (type 'video', id 'video.<slug>'), so they get the
-- library editing, history and docent-only writing of the other content.
--
-- data of a video:
--   youtubeId    the YouTube id (11 characters)
--   kind         'short' | 'teaser' | 'lesson'  (short and teaser are upright 9:16, lesson 16:9)
--   level        A0–B2; missing = the level of its first topic
--   title        shown in the app; titleEn optional, for the English UI
--   topicIds     the grammar topics it belongs to
--   publishedAt  optional ISO time; the app hides the video before it (scheduled videos)
-- data of a topic gets videoIds: the videos shown on that topic, in order (a
-- selection of the videos that have the topic in their topicIds).

alter table public.content_items drop constraint content_items_id_check;
alter table public.content_items add constraint content_items_id_check
  check (id ~ '^(word|sentence|topic|exercise|video)\.[a-z0-9][a-z0-9._-]*$');

alter table public.content_items drop constraint content_items_type_check;
alter table public.content_items add constraint content_items_type_check
  check (type in ('word', 'sentence', 'topic', 'exercise', 'video'));

-- A video always has a YouTube id and a known kind.
alter table public.content_items add constraint content_items_video_check
  check (
    type <> 'video'
    or (
      coalesce(data->>'youtubeId', '') ~ '^[A-Za-z0-9_-]{11}$'
      and data->>'kind' in ('short', 'teaser', 'lesson')
    )
  );

-- Published videos for the public pages (scripts/build-seo.mjs), built at deploy time.
create or replace function public.public_videos()
returns table (
  id text,
  youtube_id text,
  kind text,
  level text,
  title text,
  title_en text,
  topic_slugs text[],
  published_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.data->>'youtubeId',
    c.data->>'kind',
    c.data->>'level',
    c.data->>'title',
    c.data->>'titleEn',
    coalesce(
      (select array_agg(substr(t, length('topic.') + 1)) from jsonb_array_elements_text(c.data->'topicIds') as t),
      '{}'
    ),
    nullif(c.data->>'publishedAt', '')::timestamptz
  from public.content_items c
  where c.type = 'video'
    and (coalesce(c.data->>'publishedAt', '') = '' or (c.data->>'publishedAt')::timestamptz <= now())
  order by c.id;
$$;

revoke all on function public.public_videos() from public;
grant execute on function public.public_videos() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- First example: the videos of "huis en thuis" (A1), in this order on the topic.
-- Only where that topic exists (not in an empty local database).

do $$
declare
  topic_id constant text := 'topic.huis-en-thuis';
  ids constant text[] := array['video.where-did-the-to-go', 'video.ik-ben-huis', 'video.dutch-house-tour', 'video.huis-or-thuis'];
begin
  if not exists (select 1 from public.content_items where id = topic_id) then
    return;
  end if;

  insert into public.content_items (id, type, data) values
    ('video.where-did-the-to-go', 'video', jsonb_build_object(
      'youtubeId', 'nlTtV9Y-Zg8', 'kind', 'short', 'level', 'A1',
      'title', 'Where did the "to" go?', 'topicIds', jsonb_build_array(topic_id))),
    ('video.ik-ben-huis', 'video', jsonb_build_object(
      'youtubeId', 'W7NePxRplKQ', 'kind', 'short', 'level', 'A1',
      'title', 'Ik ben huis = I am a house?!', 'topicIds', jsonb_build_array(topic_id),
      'publishedAt', '2026-12-15T18:30:00.000Z')),
    ('video.dutch-house-tour', 'video', jsonb_build_object(
      'youtubeId', 'RIeIGY-K1UY', 'kind', 'short', 'level', 'A1',
      'title', 'A Dutch house tour', 'topicIds', jsonb_build_array(topic_id),
      'publishedAt', '2026-12-16T18:30:00.000Z')),
    ('video.huis-or-thuis', 'video', jsonb_build_object(
      'youtubeId', 'gfF97z6taMw', 'kind', 'lesson', 'level', 'A1',
      'title', 'Huis or thuis?', 'topicIds', jsonb_build_array(topic_id)))
  on conflict (id) do nothing;

  update public.content_items
  set data = jsonb_set(data, '{videoIds}', to_jsonb(ids))
  where id = topic_id and not (data ? 'videoIds');
end;
$$;
