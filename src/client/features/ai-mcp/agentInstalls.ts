import { ClaudeIcon, OpenAIIcon } from "./AgentIcons";

// newChatUrl opens a new chat with the prompt filled in.
// Replace href values with your approved ChatGPT Apps Directory and Claude
// Connectors Directory listing URLs once published.
export const ONE_CLICK_INSTALLS = [
  {
    agent: "chatgpt",
    name: "ChatGPT",
    href: "/docs#connect-chatgpt",
    newChatUrl: (prompt: string) =>
      `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`,
    Icon: OpenAIIcon,
  },
  {
    agent: "claude",
    name: "Claude",
    href: "/docs#connect-claude",
    newChatUrl: (prompt: string) =>
      `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
    Icon: ClaudeIcon,
  },
];
