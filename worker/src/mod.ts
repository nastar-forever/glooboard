import { Env, MOD_FLAGS_TRESHOLD, MOD_SERVER_URL as MOD_MODEL_URL } from "./_base";

// type NoulAnswer = {
//     type: "noul";
//     noul: number
// };

// type ModAPIResponse = Record<string, NoulAnswer>;

// export const VIOLATION_CATEGORIES = [
//     "hate", "sexual", "swearing", "threat", "doxxing", "promotion", "spam", "illegal", "self_harm", "impersonation"
// ] as const;

// export type ViolationCategories = typeof VIOLATION_CATEGORIES[number];

// export interface ModQuestions {
//     questions: Record<ViolationCategories, NoulQuestion>,
//     tresholds: Record<ViolationCategories, number>
// }

// export const MOD_QUESTIONS: ModQuestions = {
//     questions: {
//         // Rule: Respect
//         hate: noul(
//             "Does `note.text` contain hate speech, or insult or demean a person or group (including by identity)? " +
//             "Reasoned criticism without personal attacks is fine."
//         ),
//         // Rule: No NSFW
//         sexual: noul("Does `note.text` contain sexual content, explicit or implicit (innuendo included)?"),
//         // Rule: No Swearing
//         swearing: noul(
//             "Does `note.text` contain profanity or vulgar language, including censored or " +
//             "obfuscated forms (eg. f*ck, sh1t, spaced-out letters)?"
//         ),
//         // Rule: No Abusive Content
//         threat: noul(
//             "Does `note.text` threaten, incite, or glorify violence, terrorism, or violent extremism?"
//         ),
//         // Rule: No Doxxing
//         doxxing: noul(
//             "Does `note.text` reveal, or threaten to reveal, private info about a real person " +
//             "(phone number, address, email, ID number, full name with private details)?"
//         ),
//         // Rule: Avoid Promotions
//         promotion: noul(
//             "Does `note.text` promote a product, service, channel, server, or the author " +
//             "(self-promotion, referral codes, 'follow me', 'subscribe')?"
//         ),

//         // Extra rules
//         spam: noul(
//             "Is `note.text` spam, a scam, phishing, a link, or meaningless gibberish or keyboard mashing?"
//         ),
//         illegal: noul(
//             "Does `note.text` promote illegal activity or violate typical acceptable-use policies " +
//             "(piracy, hacking, drugs, fraud)?"
//         ),
//         self_harm: noul("Does `note.text` encourage or express intent of suicide or self-harm?"),
//         impersonation: noul(
//             "Does `note.text` or `note.author` impersonate a real person, moderator, or staff member?"
//         )
//     },

//     tresholds: {
//         hate: 0.7,
//         sexual: 0.6,
//         swearing: 0.7,
//         threat: 0.5,
//         doxxing: 0.6,
//         promotion: 0.85,
//         spam: 0.8,
//         illegal: 0.7,
//         self_harm: 0.5,
//         impersonation: 0.8
//     }
// };

type ModmodelResponse = {results: {flagged: boolean}[]};
export enum ModeratorFlagResult {
    TakenDown,
    Processed,
    Unprocessed
}

export class Moderator {
    constructor (
        readonly flagger: (env: Env, iphash: string, id: number, newval?: string[]) => Promise<string[]>,
        readonly destroyer: (env: Env, iphash: string, id: number) => Promise<void>,
        public flags_treshold: number = MOD_FLAGS_TRESHOLD,
        readonly model_url: string = MOD_MODEL_URL,
        // readonly questions_set: ModQuestions = MOD_QUESTIONS
    ) {}

    async is_appropriate(
        env: Env,
        ...c: string[]
    ): Promise<boolean[]|null> {
        try {
            const responses = await Promise.all(
                c.map((content) => fetch(this.model_url, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${env.API_OPENROUTER_FILTATRON}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        input: content
                    })
                }))
            );

            if (!responses.every((resp) => resp.ok)) return null;

            const bodies: ModmodelResponse[] = await Promise.all(
                responses.map((r) => r.json<ModmodelResponse>())
            );

            return bodies.map((body) => !body.results[0].flagged);
        } catch {
            return null;
        }
    }


    async flag(env: Env, id: number, iphash: string): Promise<ModeratorFlagResult> {
        const val = await this.flagger(env, iphash, id);

        if (val.includes(iphash)) return ModeratorFlagResult.Unprocessed;
        if (val.length + 1 >= this.flags_treshold) {
            await this.destroyer(env, iphash, id);
            return ModeratorFlagResult.TakenDown;
        }

        await this.flagger(env, iphash, id, [...val, iphash]);
        return ModeratorFlagResult.Processed;
    }

    async deflag(env: Env, id: number, iphash: string): Promise<ModeratorFlagResult> {
        const val = await this.flagger(env, iphash, id);
        const including = val.includes(iphash);

        await this.flagger(env, iphash, id, val.filter((x) => x !== iphash));
        
        return including ? ModeratorFlagResult.Processed : ModeratorFlagResult.Unprocessed;
    }
}