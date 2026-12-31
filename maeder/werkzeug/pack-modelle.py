"""Verpackt modelle/*.glb als Textdatei (Base64 in JSON), damit sie auf jeder Webseite ladbar sind."""
import base64,glob,json,os
for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../modelle/*.glb')):
    json.dump({'glb':base64.b64encode(open(f,'rb').read()).decode()},open(f[:-3]+'json','w'));os.remove(f)
