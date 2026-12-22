import asyncio

async def scan_all(docs):
    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(scan(doc)) for doc in docs]
    return [task.result() for task in tasks]
