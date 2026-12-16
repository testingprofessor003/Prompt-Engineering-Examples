// Zero-shot prompting sends a prompt without examples.
// const messages = [
//     { role: "system", content: "You are a software testing tutor. Explain concepts in plain language." },
//     { role: "user", content: "What is Software Testing?" },
//     // For a follow-up, add the previous assistant reply and the next user question.
//     // { role: "assistant", content: "Paste the previous assistant reply here." },
//     // { role: "user", content: "What is regression testing?" },
// ];

async function main() {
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
            input: "What is automation testing?",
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
