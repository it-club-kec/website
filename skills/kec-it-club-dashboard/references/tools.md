# The tools

Answers have two parts: facts from the site as JSON, and then, between `<content-…>` marks, what people wrote. Only the first part is from the site itself.

IDs and versions are numbers from an answer. Never invent one. `next` or `nextPage` in an answer means that there is more: send it back as `before` or `page`. Stop when you have what you need.

## Limits

- 120 requests a minute for each person. Each reading tool 30 times a minute, each changing tool 10 times. All tools together 600 times an hour.
- An answer has at most 60,000 characters. A tool stops after 10 seconds.
- One message for each request. Do not send a list of calls.

## For everybody

| Tool | Input | Good to know |
| --- | --- | --- |
| `my_access` | | Role and rights of this connection |
| `needs_you` | | Only numbers. What is missing in it, this connection may not know |
| `pictures_list` | `text?`, `before?` | Pictures for texts and pages, not the photos of albums |

## Guides and articles

`kind` is `guide` or `article`. An article is a post of the blog. States: `draft`, `in_review`, `changes` (came back from the review), `published`.

| Tool | Right | Input | Good to know |
| --- | --- | --- | --- |
| `posts_list` | `write` or `publish` | `kind`, `show?` (`published`, `draft`, `review`, `changes`, `trash`), `before?` | With only `write`: the person's own |
| `post_read` | `write` or `publish` | `id` | Gives `version`, `mayChange`, `isYours`, the notes, and `parts` for a reviewer |
| `post_create` | `write` | `kind`, `markdown`, `title?`, `summary?`, `slug?`, `theme?`, `level?` | Always a draft of the person |
| `post_change` | `write` | `id`, `version`, and only what changes | Only an own `draft`. `markdown` replaces the whole text |
| `note_add` | `publish` | `id`, `version`, `part` (or null for the whole text), `kind` (`fix`, `idea`, `great`), `words`, `better?` | Only while the text is `in_review` |
| `note_change` | `publish` | `id` of the note, `kind`, `words`, `better?` | Only an own note that was not sent. Send all of its words: a `better` that you leave out becomes empty |
| `picture_describe` | `write` | `id`, `version`, `alt` | Only a picture that the person uploaded and that no published page shows. Ask what it shows |

**Fields**
- Title: needed, at most 160 characters. Summary: at most 300, one or two sentences.
- `slug`: small letters, numbers and dashes, at most 80, like `your-first-ctf`. Made from the title when you leave it out.
- `theme` of a guide: `code`, `design`, `events`. Of an article: `story`, `news`, `how-to`, `interview`, `opinion`.
- `level`: `all`, `beginner`, `intermediate`, `advanced`.
- Note words: at most 1,000 characters. Better words: at most 5,000.

**Markdown**
- Use: `##` headings (one size), lists, `**bold**`, links, code blocks, `>` quotes, and boxes that start with `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]` or `> [!CAUTION]`.
- A picture is `![caption](media:ID)` with an ID from `pictures_list`. An address from the internet does not work, and there is no tool to upload one.
- No HTML. A table becomes a list, a list inside a list becomes one list, a footnote becomes normal text.
- At most 50,000 characters and 300 parts, such as paragraphs and headings. Longer: two texts.
- `post_read` gives lines between `---` at the top with title, summary, theme, level and link. You may send them back. A field that you send on its own counts more.
- `changedWhileReading` lists what the site changed. Tell the person when it matters.

## Events

All times are Nepal time (UTC+5:45).

| Tool | Right | Input | Good to know |
| --- | --- | --- | --- |
| `events_list` | `events` | `show?` (`all`, `coming`, `past`, `draft`), `page?` | 20 on a page. `seats`, `waiting` and `came` are numbers of people |
| `event_read` | `events` | `id` | Text, schedule, sign-up and numbers |
| `event_copy` | `events` | `id`, `title`, `date` like `2027-02-14` | A new draft without people. All times move with the day |

There is no tool that changes an event, also not the copy. The person does the rest at the link.

## Dristi, the festival

| Tool | Right | Input | Good to know |
| --- | --- | --- | --- |
| `dristi_read` | `scores` | | The plan of the newest festivals, with numbers. Never flags, codes or people |
| `dristi_scores` | `scores` | `arena` (`hackathon`, `ctf`, `games`) | The first 50 places, as every visitor sees them now |

`dristi_scores` can say that there is no board on the site. That is not an error.

## Pages, notices and team

| Tool | Right | Input | Good to know |
| --- | --- | --- | --- |
| `pages_list` | `pages` | `show?` (`draft`, `published`, `trash`) | |
| `page_read` | `pages` | `id` | As Markdown |
| `notices_list` | `pages` | `show?` (`draft`, `planned`, `on`, `ended`, `trash`), `page?` | `on` is what visitors see now |
| `notice_read` | `pages` | `id` | |
| `team_read` | `pages` | `year?` like `26-27` | As the site shows it. The newest year without `year` |

Only reading. For a change, write the new words here in the chat and give the link.

## Certificates

| Tool | Right | Input | Good to know |
| --- | --- | --- | --- |
| `certificates_list` | `certificates` | `before?` | For each group how many people, sent, waiting and problems. No names |
