# attempting to load contexts of Qur'an quotations from the original texts.
# problems: 
# 1. there seems to be something wrong with the start_text_tok and end_text_tok numbers;
#    sometimes they are much more apart than the length of the Qur'an ngram.


import os
import re
from openiti.helper.ara import ar_tok
from openiti.helper.funcs import get_all_text_files_in_folder
import math
import json
import csv


# get the text id from the original json file? I should get this from the server.
fn_lookup_fp = "resources/@text_ids.json"
with open(fn_lookup_fp, mode="r", encoding="utf-8") as file:
    fn_lookup_d = json.load(file)

def get_context(fp, start_tok, end_tok, context=50, tok_regex=ar_tok):
    with open(fp, mode="r", encoding="utf-8") as file:
        text = file.read()
    header, text = re.split("#META#Header#End#", text, maxsplit=1)
    toks = re.findall(ar_tok, text)
    context_before = " ".join(toks[max([start_tok-context, 0]):start_tok])
    context_after = " ".join(toks[end_tok+1:end_tok+context+1])
    context = " ".join(toks[start_tok:end_tok+1])
    return context_before + " ** " + context + " ** " + context_after

fp = r"D:/AKU/OpenITI/25Y_repos/0450AH/data/0434AnonymousDruze/0434AnonymousDruze.RasailHikma/0434AnonymousDruze.RasailHikma.EScr20102915-ara1"
fp = r"D:/AKU/OpenITI/25Y_repos/0450AH/data/0434MultipleDruze/0434MultipleDruze.RasailHikma/0434MultipleDruze.RasailHikma.Kraken210827001347-ara1"
fp = "D:/AKU/OpenITI/25Y_repos/0450AH/data/0449AbuFathKarajiki/0449AbuFathKarajiki.KanzFawaid/0449AbuFathKarajiki.KanzFawaid.Masaha004568Vols-ara1"
#print(get_context(fp, 16437,16441 , context = 0))
#print(get_context(fp, 16974,16978 , context = 0))
#print(get_context(fp, 83703,83714, context=0))
#input()


def get_text_fp(text_id):
    return fn_lookup_d[text_id]
print(get_text_fp(str(4399)))

# with open("data/114.6.csv", mode="r", encoding="utf-8") as file:
#     for row in csv.DictReader(file):
#         row[]