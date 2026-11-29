#!/bin/sh
# Syntax-Prüfung des eingebetteten Skripts
cd "$(dirname "$0")/.." && python3 -c "
s=open('dist/index.html',encoding='utf-8').read(); i=s.index('<script>',42000); j=s.index('</script>',i); open('/tmp/ir_main.js','w',encoding='utf-8').write(s[i+8:j])" && node --check /tmp/ir_main.js && echo SYNTAX_OK
