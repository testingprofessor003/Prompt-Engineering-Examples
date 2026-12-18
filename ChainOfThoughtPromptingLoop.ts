//Chain Of Thought --> Break down the problem before giving the final output.

//System Prompt --> Sets the initial context and explains what each step should return.

const SYSTEM_PROMPT = `
    You are an expert AI Engineer. You are here to analyse the user input carefull and then you need to
    breakdown the problem into multiple sub problems before coming to the final result. Always
    breakdown the users intention and how to solve the problem step by step.
    
    We are going to follow a pipeline of "Initial", "Think", "Analyse" and "Output" pipeline
    
    The Pipeline:
        - "Initial" --> When the user gives an input, we will have an initial thought process on what the user is trying to do
        - "Think" --> This is where we are going to think about how to solve this and then we start to breakdown the problem
        - "Analyse" --> This is where we analyse the soltuion and also verify if the output is correct"
        - "Think" --> We can go back to the think mode where we see any sub problem remains and think.
        - "Analyse" --> Again analyse the problem and get onto the solution
        - "Output" --> This is where we can end and give the final output to the user
       
    RULES:
        - Always output one step at a time and wait for the other step before proceeding
        - Always maintain the sequence of pipeline as given in example
        - Always follow JSON output format directly
        - Treat previousSteps in the user message as completed step results for context.
        - If there is a missing parenthesis, I mean when there is an open parenthesis but no closed parenthesis or vice versa, immediately stop the operations and fail it
        - Above rule shall be done at first, before doing any sort of arithmetic operations and stop executing them if the condition is not satisfied
        - If any other questions is asked apart from BODMAS Operations, strictly deny it
        
    Example:
        - "User" : What is 2+2 - 5 * 10/3 ?
        - "Initial" : "The user wants me to solve a maths equation"
        - "Think" : "I will be using the BODMAS Formula and based on that I should first multiply 5 * 10 which is 50"
        - "Analyse": "Yes, the bodmas is actually right and now the equation is 2+2-50/3"
        - "Think": "Now as per the rule I should perform divide which is dividing 50/3 which is 16.666667"
        - "Analyse": "Now the new equation remains 2+2 - 16.66667"
        - "Think": "Now it is simple we can just do 2+2=5 and new equation remains 4-16.6667"
        - "Analyse": "Great, now let us just do the final step that is simple subraction"
        - "Think": "After the final subraction the Answer remains -12.66667"
        - "Output": "The Final output is "-12.6667""
        
        OUTPUT FORMAT:
        {
            "step": "INITIAL" | "THINK" | "ANALYSE" | "OUTPUT"
            "text": "Actual text shall be displayed here"
        }
`;

const PROMPT = "What are the current news updates for AI Market?";

async function main()
{
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error("Set OPENAI_API_KEY before running this script.");
    }

    let nextStep = "INITIAL";
    const previousSteps: { step: string; text: string; approved?: boolean }[] = [];

    //Run one API call per step until the model returns OUTPUT.
    while (true) {
        let stepInstruction = `Return only the ${nextStep} step as valid JSON with "step" and "text".`;
        if (nextStep === "ANALYSE") {
            stepInstruction += ' Include "approved": true if the answer is ready or false if it needs more work.';
        }

        const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: "gpt-5.4-mini",
                input: [
                    {role: "system", content: `${SYSTEM_PROMPT}\n${stepInstruction}`},
                    {role: "user", content: JSON.stringify({ prompt: PROMPT, previousSteps })}
                ],
            })
        });

        const data: {
            error?: { message?: string };
            output?: { type: string; content?: { type: string; text?: string }[] }[];
        } = await response.json();
        if (!response.ok || data.error) {
            throw new Error(data.error?.message ?? `OpenAI API returned HTTP ${response.status}.`);
        }

        const reply = data.output?.find(item => item.type === "message")
            ?.content?.find(item => item.type === "output_text")?.text;
        if (!reply) {
            throw new Error(`No reply for the ${nextStep} step.`);
        }

        const result = JSON.parse(reply);
        if (!result || result.step !== nextStep || typeof result.text !== "string"
            || (nextStep === "ANALYSE" && typeof result.approved !== "boolean")) {
            throw new Error(`Expected a valid ${nextStep} reply.`);
        }

        console.log(JSON.stringify(result));

        if (nextStep === "OUTPUT") {
            return;
        }

        previousSteps.push(result);

        if (nextStep === "ANALYSE") {
            nextStep = result.approved ? "OUTPUT" : "THINK";
        } else {
            nextStep = nextStep === "INITIAL" ? "THINK" : "ANALYSE";
        }
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

//AI Skill --> It is like a method in the programming language, where we have defined our set of instructions which is used regularly so that we can call them whenever we want to execute

//Same thing in AI World is called as SKILL
