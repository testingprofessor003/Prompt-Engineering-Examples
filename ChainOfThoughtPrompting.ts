//Chain Of thought --> We Provide the instructions to the model like  "Hey model, we have some breakdown of the problem and solve it before giving the final output"

//System Prompt --> Sets the initial context and influences the output of the model

//We are making the LLM Model do some overthinking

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
`

//Since we have not written anything to orchestrate the operations via Loop Engineering, we are using a concept of assistant to do the operations

const ASSISTANT_ONE=` {
    step: "Initial",
    text: "The user wants me to solve a mathematical equation using Basic Arithmetic Operations"
    }
`

const ASSISTANT_TWO= `
    {
    step: "THINK"
    text: "I will follow the BODMAS Rule which tells us to do the Multiplication First"
    }
`

let PROMPT = "What is 2+10-5*30";

const messages= [
    {role: "system", content: SYSTEM_PROMPT},
    {role: "user", content: PROMPT},
    {role: "assistant", content: ASSISTANT_ONE},
    {role: "assistant", content: ASSISTANT_TWO},
    {role: "assistant", content: ASSISTANT_ONE},
    {role: "assistant", content: ASSISTANT_TWO},
    {role: "assistant", content: ASSISTANT_ONE},
    {role: "assistant", content: ASSISTANT_TWO}

];


async function main()
{
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error("Set OPENAI_API_KEY before running this script.");
    }

    const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: "gpt-5.4-mini",
            input: messages,
        })
    });

    const data: { error?: { message?: string } } = await response.json();
    if (!response.ok || data.error) {
        throw new Error(data.error?.message ?? `OpenAI API returned HTTP ${response.status}.`);
    }

    console.log(`Response status: ${response.status}`);
    console.log(`Response body: ${data.output[0].content[0].text}`);
}


main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});