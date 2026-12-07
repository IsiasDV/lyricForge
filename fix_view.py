p = 'index.html'
with open(p,'r') as f: s=f.read()

startTxt = "document.getElementById('btn-view-3d').addEventListener('click', async () => { if (!viewport3d) { initViewport3D(); } return;"
endTxt = "    });"

startIdx = s.index(startTxt)
endIdx = s.index(endTxt, startIdx) + len(endTxt)

replacement = "document.getElementById('btn-view-3d').addEventListener('click', () => {\n      const panel = document.getElementById('camera-controls');\n      panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';\n    });"

s = s[:startIdx] + replacement + s[endIdx:]
with open(p,'w') as f: f.write(s)
print('patched')
