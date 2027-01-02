"""Display verifiable coverage without publishing source code or test data."""
from pathlib import Path
import xml.etree.ElementTree as ET

path=Path('backend/target/site/jacoco/jacoco.xml')
root=ET.parse(path).getroot()
counts={item.attrib["type"]:item.attrib for item in root.findall('counter')}
print("## Couverture JaCoCo\n\n|Indicateur|Couvert|Total|Taux|\n|---|---:|---:|---:|")
for item in ['LINE','BRANCH','METHOD','CLASS']:
    covered=int(counts[item]['covered'])
    total=covered+int(counts[item]['missed'])
    print(f"|{item}|{covered}|{total}|{covered/total:.1%}|")
    if item=='LINE' and covered/total < 0.75:
        raise SystemExit("Couverture des lignes inférieure à 75 %")
