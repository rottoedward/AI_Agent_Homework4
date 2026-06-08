import { input } from "@inquirer/prompts";
import { client, DEFAULT_MODEL } from "./lib/openai.js";
import * as allTools from "./tools/index.js";
import { toOpenAITool } from "./utils/func-tool.js"
import { spinner } from "./utils/spinner.js";
import { initMessage, addMessage, addClientMessage, getMessages } from "./db/messages.js";

const toolList = Object.values(allTools);
const tools = toolList.map(toOpenAITool);
const AVAILABLE_TOOLS = Object.fromEntries(
    toolList.map((t) => [t.name, t.fn]),
);

await initMessage(
  "你可以用工具查詢天氣和時間，並以繁體中文回答問題。"
);

try
{
    while (true) {
        const userQuestion = (
        await input({ message: "請輸入您的問題：" })
        ).trim();

        if (userQuestion === "") continue;
        if (userQuestion.toLowerCase() === "exit") {
            console.log("謝謝您的提問，再見");
            break;
        }

        await addMessage(userQuestion);

        const spin = spinner("思考中...").start();
        const response = await client.chat.completions.create({
            model: DEFAULT_MODEL,
            messages: getMessages(),
            tools,
            tool_choice: "auto",
        });

        spin.stop();

        const message = response.choices[0].message;
        await addClientMessage(message);

        if (!message.tool_calls || message.tool_calls.length === 0) {
            console.log(message.content);
            break;
        }
        
        for (const toolCall of message.tool_calls) {
            const fnName = toolCall.function.name;
            const args = JSON.parse(toolCall.function.arguments);
            console.log(`\n[呼叫 tool] ${fnName}(${JSON.stringify(args)})`);
            
            const fn = AVAILABLE_TOOLS[fnName];
            const result = await fn(args);
            
            await addMessage(JSON.stringify(result), "tool", toolCall.id);
        }
        const replySpinner = spinner("思考中...").start();
        const response1 = await client.chat.completions.create({
            model: DEFAULT_MODEL,
            messages: getMessages()
        });
        replySpinner.stop();
        const message1 = response1.choices[0].message;
        console.log(message1.content);
        await addClientMessage(message1);
    }
} catch (err) {
  if (err.name === "ExitPromptError") {
    console.log("謝謝您的提問，再見");
  } else {
    throw err;
  }
}