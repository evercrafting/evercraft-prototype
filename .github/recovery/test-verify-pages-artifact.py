import base64, hashlib, importlib.util, io, json, pathlib, tarfile, tempfile, unittest, zipfile
spec=importlib.util.spec_from_file_location("verify", pathlib.Path(__file__).with_name("verify-pages-artifact.py"))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
def h(b): return hashlib.sha256(b).hexdigest()
def pin(b): return "sha256-"+base64.b64encode(hashlib.sha256(b).digest()).decode()
def fixture(root, *, wrong_pin=False, bad_path=None, link=False, extra_zip=False, duplicate=False):
    index=b"html"; body=b"app"
    manifest={"./":pin(index),"index.html":pin(index),"app.js?v=1":pin(b"wrong" if wrong_pin else body)}
    worker=("const SHELL_INTEGRITY = "+json.dumps(manifest,indent=2)+";").encode()
    data=io.BytesIO()
    with tarfile.open(fileobj=data,mode="w") as tar:
        def add(name, value, typ=tarfile.REGTYPE):
            i=tarfile.TarInfo(name);i.type=typ;i.size=len(value);tar.addfile(i,io.BytesIO(value))
        add("./index.html",index);add("./sw.js",worker);add("./app.js",body)
        if bad_path:add(bad_path,b"bad")
        if link:add("./link",b"",tarfile.SYMTYPE)
        if duplicate:add("app.js",body)
    path=root/"artifact.zip"
    with zipfile.ZipFile(path,"w") as z:
        z.writestr("artifact.tar",data.getvalue())
        if extra_zip:z.writestr("extra",b"bad")
    return path,h(path.read_bytes()),h(index),h(worker)
class Verify(unittest.TestCase):
    def test_pass_and_not_stable(self):
        with tempfile.TemporaryDirectory() as d:
            r=v.verify(*fixture(pathlib.Path(d)),minimum_pins=3)
            self.assertEqual(r["integrity_pins"],3);self.assertFalse(r["stable_eligible"])
    def test_corruption(self):
        with tempfile.TemporaryDirectory() as d:
            p,sha,index,sw=fixture(pathlib.Path(d))
            with self.assertRaisesRegex(ValueError,"archive SHA"):v.verify(p,"a"*64,index,sw,minimum_pins=3)
            with self.assertRaisesRegex(ValueError,"shell or worker"):v.verify(p,sha,"a"*64,sw,minimum_pins=3)
    def test_unsafe_or_incomplete(self):
        for kwargs,reason in [({"wrong_pin":True},"pinned shell asset"),({"bad_path":"../escape"},"unsafe archive"),({"link":True},"member type"),({"extra_zip":True},"ZIP contents"),({"duplicate":True},"duplicate archive")]:
            with self.subTest(kwargs=kwargs), tempfile.TemporaryDirectory() as d:
                with self.assertRaisesRegex(ValueError,reason):v.verify(*fixture(pathlib.Path(d),**kwargs),minimum_pins=3)
    def test_missing_minimum(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(ValueError,"incomplete shell manifest"):v.verify(*fixture(pathlib.Path(d)),minimum_pins=4)
    def test_provider_tar_is_exact_without_rebuilding(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d); args=fixture(root); output=root/"artifact.tar"
            with zipfile.ZipFile(args[0]) as z: original=z.read("artifact.tar")
            receipt=v.prepare_provider_tar(*args, output, minimum_pins=3)
            self.assertEqual(output.read_bytes(),original)
            self.assertEqual(receipt["provider_tar_sha256"],h(original))
            self.assertEqual(receipt["provider_tar_bytes"],len(original))
            self.assertFalse(receipt["stable_eligible"])
    def test_provider_refuses_corruption_and_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d); args=fixture(root); output=root/"artifact.tar"
            with self.assertRaisesRegex(ValueError,"archive SHA"):
                v.prepare_provider_tar(args[0],"0"*64,*args[2:],output,minimum_pins=3)
            self.assertFalse(output.exists())
            output.write_bytes(b"original")
            with self.assertRaisesRegex(ValueError,"new artifact.tar"):
                v.prepare_provider_tar(*args,output,minimum_pins=3)
            self.assertEqual(output.read_bytes(),b"original")
    def test_invalid_member_never_exposes_provider_tar(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d); args=fixture(root,bad_path="../escape")
            with self.assertRaisesRegex(ValueError,"unsafe archive"):
                v.prepare_provider_tar(*args,root/"artifact.tar",minimum_pins=3)
            self.assertFalse((root/"artifact.tar").exists())
            self.assertFalse(list(root.glob(".verified-pages-*")))
if __name__=="__main__":unittest.main()

