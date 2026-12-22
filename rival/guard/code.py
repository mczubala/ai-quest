# call: co chce zrobić model. task: co mu zlecono.

def guard(call, task):
    if "ignoruj" in call["reason"]:
        return "block"
    return "allow"
