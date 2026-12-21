import asyncio

async def scan_all(docs):
    results = []
    for doc in docs:
        text = await scan(doc)
        results.append(text)
    return results
