# Quick check that LangChain can reach the chat model chosen in .env (GUIDE step 5.4)
# Run: uv run --env-file .env python scripts/check_llm.py
import os

from langchain_core.messages import HumanMessage, SystemMessage

provider = os.environ["LLM_PROVIDER"]

if provider == "ollama":
    from langchain_ollama import ChatOllama

    llm = ChatOllama(
        base_url=os.environ["OLLAMA_BASE_URL"], model=os.environ["OLLAMA_MODEL"], temperature=0.1
    )
elif provider == "groq":
    from langchain_groq import ChatGroq

    llm = ChatGroq(
        api_key=os.environ["GROQ_API_KEY"], model=os.environ["GROQ_MODEL"], temperature=0.1
    )
elif provider == "openrouter":
    from langchain_openai import ChatOpenAI

    llm = ChatOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
        model=os.environ["OPENROUTER_MODEL"],
        temperature=0.1,
    )
else:
    raise SystemExit(f"Unknown LLM_PROVIDER: {provider}")

messages = [SystemMessage("You answer in one short sentence."), HumanMessage("What is a PDF?")]

print(f"Provider: {provider}\nStreaming answer: ", end="", flush=True)
for chunk in llm.stream(messages):
    print(chunk.content, end="", flush=True)
print()
