import { Env, MOD_FLAGS_TRESHOLD, MOD_SERVER_URL as MOD_MODEL_URL } from "./_base";
import { ChoiceQuestion, noul, NoulQuestion, score, ScoreQuestion } from "@typesafe-ai/sdk";

type NoulAnswer = {
    type: "noul";
    noul: number
};

type ChoiceAnswer = {
    type: "choice";
    choice: string;
    confidence: number;
    probabilities: Record<string, number>
};

type ScoreAnswer = {
    type: "score";
    score: number;
    confidence: number;
};

export interface ModQuestions {
    questions: Record<string, NoulQuestion|ChoiceQuestion|ScoreQuestion>,
    tresholds: Record<string, number>
}

type ModAPIResponse = Record<string, NoulAnswer>;

export const MOD_QUESTIONS: ModQuestions = {
    questions: {
        // Rule: Respect
        hate: noul(
            "Does `note.text` contain hate speech, or insult or demean a person or group (including by identity)? " +
            "Reasoned criticism without personal attacks is fine."
        ),
        // Rule: No NSFW
        sexual: noul("Does `note.text` contain sexual content, explicit or implicit (innuendo included)?"),
        // Rule: No Swearing
        swearing: noul(
            "Does `note.text` contain profanity or vulgar language, including censored or " +
            "obfuscated forms (eg. f*ck, sh1t, spaced-out letters)?"
        ),
        // Rule: No Abusive Content
        threat: noul(
            "Does `note.text` threaten, incite, or glorify violence, terrorism, or violent extremism?"
        ),
        // Rule: No Doxxing
        doxxing: noul(
            "Does `note.text` reveal, or threaten to reveal, private info about a real person " +
            "(phone number, address, email, ID number, full name with private details)?"
        ),
        // Rule: Avoid Promotions
        promotion: noul(
            "Does `note.text` promote a product, service, channel, server, or the author " +
            "(self-promotion, referral codes, 'follow me', 'subscribe')?"
        ),

        // Extra rules
        spam: noul(
            "Is `note.text` spam, a scam, phishing, a link, or meaningless gibberish or keyboard mashing?"
        ),
        illegal: noul(
            "Does `note.text` promote illegal activity or violate typical acceptable-use policies " +
            "(piracy, hacking, drugs, fraud)?"
        ),
        self_harm: noul("Does `note.text` encourage or express intent of suicide or self-harm?"),
        impersonation: noul(
            "Does `note.text` or `note.author` impersonate a real person, moderator, or staff member?"
        )
    },

    tresholds: {
        hate: 0.7,
        sexual: 0.6,
        swearing: 0.7,
        threat: 0.5,
        doxxing: 0.6,
        promotion: 0.85,
        spam: 0.8,
        illegal: 0.7,
        self_harm: 0.5,
        impersonation: 0.8
    }
};


export class Moderator {
    constructor (
        readonly flagger: {(env: Env, iphash: string, id: number, newval?: string[]): Promise<string[]>},
        readonly destroyer: {(env: Env, iphash: string, id: number): Promise<void>},
        public flags_treshold: number = MOD_FLAGS_TRESHOLD,
        readonly model_url: string = MOD_MODEL_URL,
        readonly questions_set: ModQuestions = MOD_QUESTIONS
    ) {}

    async audit(env: Env, content: Record<string, any>): Promise<boolean|null> {
        const response = await fetch(
            this.model_url, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${env.API_OPENROUTER_FILTATRON}`,
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    model: "jev-latest",
                    state: content,

                    questions: JSON.stringify(this.questions_set.questions)
                })
            }
        );

        try {
            const { answers } = await response.json() as { answers: ModAPIResponse };
            const appropriate = (Object.entries(answers).values().map(
                ([key, val], index) => {
                    return val.noul < this.questions_set.tresholds[key]
                }
            )).every(Boolean);
            return appropriate;

        } catch (err) {
            return null;
        }
    }

    async flag(env: Env, id: number, iphash: string) {
        const val = await this.flagger(env, iphash, id);
        if (new Set(val).has(iphash)) return;
        if (val.length + 1 >= MOD_FLAGS_TRESHOLD) this.destroyer(env, iphash, id);
        this.flagger(env, iphash, id, [...val, iphash])
    }
}