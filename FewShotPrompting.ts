//Few Shot prompting --> Direct Instructions but with a set of examples

const messages = [
    {
        role:"user",
        content:"What is 10+50-100+20*30 Equals?     " +
            " Do not add anything else in the answer "+
            "Examples:" +
            "- What is 5+4?" +
            "Expected Output: 9(Nine)" +
            "- What is 10+10"+
            "Expected output: 20(Twenty)"

    }
];

//When the role is mentioned as "user" --> it carries the end user request operations
const softwareTestingPrompts = [
    {
        role:"user",
        content:"What is Automation Testing?     " +
            " Do not add anything else in the answer "+
            "Examples:" +
            "- What is Software testing" +
            "Expected Output: It is used to test the applications and validate the quality of the system" +
            "- What is Development"+
            "Expected Output: It is used to build the softwares"

    }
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
            input: softwareTestingPrompts,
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