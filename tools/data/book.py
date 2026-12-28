#!/usr/bin/env python3
"""The book the writer learns from, as 27 signs: a to z and the space between words.

    python3 -I tools/data/book.py <plain text of the book> 

Lewis Carroll, Alice's Adventures in Wonderland, 1865; in the public domain. Writes public/data/alice.txt.
Everything that is not a letter becomes a space, capitals become small, apostrophes vanish.
"""
import pathlib
import re
import sys

text = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig')
a, b = text.find('*** START'), text.find('*** END')
if a >= 0:
    text = text[a:b]
text = text[text.index('Alice was beginning to get very tired'):]
text = re.sub(r'\[Illustration[^\]]*\]', ' ', text)
text = re.sub("[’‘']", '', text).lower()
text = re.sub('[^a-z]+', ' ', text).strip()
out = pathlib.Path(__file__).resolve().parents[2] / 'public/data/alice.txt'
out.write_text(text, encoding='ascii')
print(len(text), 'letters and spaces,', len(set(text.split())), 'different words:', text[:90], '...', text[-90:])
