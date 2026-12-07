# Glooboard: Bulletin from ~~Hell~~ Everyone

![alt text](./assets/readme/preview.png)

Introducing you to: Glooboard. Project made to allow everyone minds to be shared via a global shared bulletin board!

Fear not about inappropriate things, as future update aims to filter inappropriate contents (planned) via AI classification and report system!

> [!IMPORTANT]
> Although filtration AI has been implemented, but please be careful with what you say, as the AI itself not perfect.

# How this was built
Typed in TypeScript with Visual Studio Code and Live Server plugin. The API itself uses Cloudflare Worker as the backend.

About the filter, it uses [HackClub AI moderation model](https://docs.ai.hackclub.com/api/moderations.html). In addition, there's a report system, which behave as the following:
1. When a person report a note, the AI would re-review the note. If it realizes that the note content or author name is inappropriate, then the note would instantly be taken down.
2. When a person report, the note got flagged by the internal database. When a note receives three flags, the note would instantly be taken down from the database.

# How to try it
Simple! Just head out to http://nastar-forever.github.io/glooboard/.