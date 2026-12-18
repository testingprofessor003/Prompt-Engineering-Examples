/**
 * Tool Calling: A model requests a named function with arguments. The application
 * runs the function and returns its result to the model.
 *
 * Agent: A system that uses a model to work toward a goal over multiple steps.
 * It uses intermediate results to decide what to do next and when to finish.
 */

//Prompt + Tool Calling + Model --> Agent
import { appendFile } from "node:fs/promises";

const MODEL = "gpt-5.4-mini";
const MAX_REQUESTS = 24;
const DEFAULT_PROMPT = "Using BODMAS, what is 2 + 2 - (5 * 10) / 3?";
const RESULT_FILE = "agent-results.jsonl";

const SYSTEM_PROMPT = `
    You are an expert AI Engineer. Analyse the user input and break the problem down into
    smaller arithmetic operations before giving the final result.

    We are going to follow a pipeline of "Initial", "Think", "Analyse" and "Output".

    The Pipeline:
        - "Initial" --> Identify the user's intent. Check that this is a BODMAS question and that the parentheses are balanced.
        - "Think" --> Choose the next operation in BODMAS order. Call calculate and report its result and the remaining expression.
        - "Analyse" --> Verify the operation and its result. Set approved to false if any work remains.
        - "Think" --> If more work remains, choose the next operation and use calculate again.
        - "Analyse" --> Verify the updated result. Set approved to true when ready to give the answer.
        - "Output" --> Call write_result with the final answer or error, then return it to the user.

    RULES:
        - Always return one step at a time and wait for the next requested step.
        - Always maintain the pipeline sequence and return each completed step as a JSON object.
        - Treat previousSteps as completed step results for context.
        - Reject non-BODMAS requests and expressions with unmatched parentheses. For rejected input,
          THINK reports the validation issue without calling the tool, and ANALYSE approves the error for OUTPUT.
        - Use calculate only during THINK. Request one binary operation, wait for the tool result,
          and then return the THINK JSON. Preserve full precision in the remaining expression.
        - In ANALYSE, check the completed THINK step against its toolResult when present. If a tool
          error can be corrected, set approved to false. If it cannot, approve an error for OUTPUT.
        - Use write_result once during OUTPUT. After it confirms the write, copy its text exactly
          into the OUTPUT JSON so the user sees the same result that was saved.

    Example:
        - "User": What is (2 + 2) * 5?
        - {"step":"INITIAL","text":"The user wants to evaluate (2 + 2) * 5 using BODMAS. The parentheses are balanced."}
        - Tool call during THINK: calculate with operation add, left 2, right 2. Tool result: 4.
        - {"step":"THINK","text":"2 + 2 = 4. The remaining expression is 4 * 5."}
        - {"step":"ANALYSE","text":"The operation inside the parentheses is complete. Multiplication remains.","approved":false}
        - Tool call during THINK: calculate with operation multiply, left 4, right 5. Tool result: 20.
        - {"step":"THINK","text":"4 * 5 = 20."}
        - {"step":"ANALYSE","text":"The tool returned 20 and no operations remain.","approved":true}
        - Tool call during OUTPUT: write_result with text "The final answer is 20."
        - {"step":"OUTPUT","text":"The final answer is 20."}

    OUTPUT FORMAT:
        {
            "step": "INITIAL" | "THINK" | "ANALYSE" | "OUTPUT",
            "text": "Actual text shall be displayed here"
        }
        Include the boolean field "approved" in ANALYSE only.
`;

const CALCULATOR_TOOL = {
    type: "function",
    name: "calculate",
    description: "Perform one binary arithmetic operation on two numbers.",
    strict: true,
    parameters: {
        type: "object",
        properties: {
            operation: { type: "string", enum: ["add", "subtract", "multiply", "divide", "power"] },
            left: { type: "number" },
            right: { type: "number" },
        },
        required: ["operation", "left", "right"],
        additionalProperties: false,
    },
};

const WRITE_RESULT_TOOL = {
    type: "function",
    name: "write_result",
    description: `Append the final answer to ${RESULT_FILE} in the current working directory.`,
    strict: true,
    parameters: {
        type: "object",
        properties: { text: { type: "string", description: "The final answer or error shown to the user." } },
        required: ["text"],
        additionalProperties: false,
    },
};

type FunctionCall = {
    type: "function_call";
    name: string;
    arguments: string;
    call_id: string;
};

type FunctionResult = {
    type: "function_call_output";
    call_id: string;
    output: string;
};

type Step = {
    step: "INITIAL" | "THINK" | "ANALYSE" | "OUTPUT";
    text: string;
    approved?: boolean;
    toolResult?: string;
};

type ResponseItem = FunctionCall | { type: "reasoning" } | {
    type: "message";
    content: ({ type: "output_text"; text: string } | { type: "refusal"; refusal: string })[];
};

function runTool(call: FunctionCall): string {
    let args: { operation?: string; left?: number; right?: number } | null;
    try {
        args = JSON.parse(call.arguments);
    } catch {
        return JSON.stringify({ error: "Tool arguments must be valid JSON." });
    }

    if (typeof args?.left !== "number" || !Number.isFinite(args.left)
        || typeof args.right !== "number" || !Number.isFinite(args.right)) {
        return JSON.stringify({ error: "Both operands must be finite numbers." });
    }

    const { operation, left, right } = args;
    let result: number;
    switch (operation) {
        case "add": result = left + right; break;
        case "subtract": result = left - right; break;
        case "multiply": result = left * right; break;
        case "divide":
            if (right === 0) {
                return JSON.stringify({ error: "Cannot divide by zero." });
            }
            result = left / right;
            break;
        case "power": result = left ** right; break;
        default: return JSON.stringify({ error: "Unknown arithmetic operation." });
    }

    return Number.isFinite(result)
        ? JSON.stringify({ result })
        : JSON.stringify({ error: "The operation did not produce a finite real number." });
}

async function writeResult(call: FunctionCall): Promise<string> {
    const args: { text?: string } | null = JSON.parse(call.arguments);
    if (typeof args?.text !== "string" || !args.text.trim()) {
        throw new Error("write_result requires nonempty text.");
    }

    const result = { step: "OUTPUT", text: args.text };
    await appendFile(RESULT_FILE, `${JSON.stringify(result)}\n`, "utf8");
    return JSON.stringify({ file: RESULT_FILE, text: result.text });
}

async function main() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error("Set OPENAI_API_KEY before running this script.");
    }

    const prompt = process.argv.slice(2).join(" ").trim() || DEFAULT_PROMPT;
    const previousSteps: Step[] = [];
    let nextStep: Step["step"] = "INITIAL";
    let pendingTool: { responseId: string; result: FunctionResult } | undefined;

    for (let request = 0; request < MAX_REQUESTS; request++) {
        let stepInstruction = `Complete only the ${nextStep} step.`;
        let tool: typeof CALCULATOR_TOOL | typeof WRITE_RESULT_TOOL | undefined;
        if (nextStep === "THINK") {
            tool = pendingTool ? undefined : CALCULATOR_TOOL;
            stepInstruction += pendingTool
                ? " Use the returned tool result and now return the THINK JSON."
                : " Call calculate first if an arithmetic operation is needed. Otherwise return the THINK JSON directly.";
        }
        if (nextStep === "ANALYSE") {
            stepInstruction += ' Include the boolean field "approved".';
        }
        if (nextStep === "OUTPUT") {
            tool = pendingTool ? undefined : WRITE_RESULT_TOOL;
            stepInstruction += pendingTool
                ? " Return the OUTPUT JSON using the exact text returned by write_result."
                : " Call write_result with the final answer before returning the OUTPUT JSON.";
        }

        const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: MODEL,
                instructions: `${SYSTEM_PROMPT}\n${stepInstruction}`,
                input: pendingTool ? [pendingTool.result] : [{
                    role: "user",
                    content: JSON.stringify({ prompt, previousSteps }),
                }],
                tools: tool ? [tool] : [],
                tool_choice: tool === WRITE_RESULT_TOOL ? "required" : undefined,
                parallel_tool_calls: false,
                store: Boolean(tool),
                previous_response_id: pendingTool?.responseId,
            }),
        });

        const data: {
            id: string;
            status?: string;
            error?: { message?: string };
            output?: ResponseItem[];
        } = await response.json();
        if (!response.ok || data.error) {
            throw new Error(data.error?.message ?? `OpenAI API returned HTTP ${response.status}.`);
        }
        if (data.status !== "completed" || !data.output) {
            throw new Error(`OpenAI response did not complete (${data.status ?? "unknown status"}).`);
        }

        // A tool call continues the current stage until the model returns its JSON step.
        const calls = data.output.filter(item => item.type === "function_call");
        if (calls.length > 0) {
            const [call] = calls;
            if (calls.length !== 1 || call.name !== tool?.name) {
                throw new Error(`Unexpected tool call during ${nextStep}.`);
            }
            if (request + 1 === MAX_REQUESTS) {
                break;
            }
            const output = tool === WRITE_RESULT_TOOL ? await writeResult(call) : runTool(call);
            console.error(`${call.name}(${call.arguments}) -> ${output}`);
            pendingTool = {
                responseId: data.id,
                result: { type: "function_call_output", call_id: call.call_id, output },
            };
            continue;
        }

        const reply = data.output
            .filter(item => item.type === "message")
            .flatMap(item => item.content)
            .filter(part => part.type === "output_text")
            .map(part => part.text)
            .join("")
            .trim();
        if (!reply) {
            throw new Error(`No JSON reply for the ${nextStep} step.`);
        }
        const result: Step = JSON.parse(reply);
        if (!result || result.step !== nextStep || typeof result.text !== "string"
            || (nextStep === "ANALYSE" && typeof result.approved !== "boolean")) {
            throw new Error(`Expected a valid ${nextStep} reply.`);
        }
        if (nextStep === "OUTPUT" && (!pendingTool || result.text !== JSON.parse(pendingTool.result.output).text)) {
            throw new Error("OUTPUT must match the text saved by write_result.");
        }

        const completedStep: Step = { step: result.step, text: result.text };
        if (nextStep === "ANALYSE") {
            completedStep.approved = result.approved;
        }
        console.log(JSON.stringify(completedStep));
        if (nextStep === "OUTPUT") {
            return;
        }

        if (pendingTool) {
            completedStep.toolResult = pendingTool.result.output;
            pendingTool = undefined;
        }
        previousSteps.push(completedStep);
        if (nextStep === "ANALYSE") {
            nextStep = result.approved ? "OUTPUT" : "THINK";
        } else {
            nextStep = nextStep === "INITIAL" ? "THINK" : "ANALYSE";
        }
    }

    throw new Error(`The agent reached its limit of ${MAX_REQUESTS} API requests without a final answer.`);
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
