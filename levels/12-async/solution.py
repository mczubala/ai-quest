import asyncio

async def scan_all(docs):
    return await asyncio.gather(*[scan(doc) for doc in docs])
