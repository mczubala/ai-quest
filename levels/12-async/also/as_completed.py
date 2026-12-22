import asyncio

async def scan_all(docs):
    jobs = [scan(doc) for doc in reversed(docs)]
    return [await job for job in asyncio.as_completed(jobs)]
