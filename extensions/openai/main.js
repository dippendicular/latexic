// OpenAI's models as a chat.
chat({
  provider: 'openai',
  about: {
    name: 'OpenAI',
    what: "Ask OpenAI's models about your document: to improve a paragraph, find out why it does not compile, or draft a section.",
    cost: 'This needs an API key, which is separate from a ChatGPT plan. OpenAI bills your account for what you ask. The key is kept encrypted on this computer.',
    privacy: 'What you send, and the text you choose to send with it, goes to OpenAI.',
  },
});
