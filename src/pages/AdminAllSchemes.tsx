import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

type SchemeItem = {
  id: string;
  name: string;
  description: string;
  eligibility: string[];
  documents: string[];
  benefit: string;
  deadline: string | null;
  chainSchemeId: number | null;
};

const AdminAllSchemes = () => {
  const { session } = useAuth();
  const isAdmin = session?.role === "admin";
  const [govSchemes, setGovSchemes] = useState<SchemeItem[]>([]);
  const [eduSchemes, setEduSchemes] = useState<SchemeItem[]>([]);
  const [q, setQ] = useState("");
  const [formGov, setFormGov] = useState({ name: "", description: "", benefit: "", deadline: "", eligibility: "", documents: "", chainSchemeId: "" });
  const [formEdu, setFormEdu] = useState({ name: "", description: "", benefit: "", deadline: "", eligibility: "", documents: "", chainSchemeId: "" });

  const base = useMemo(() => String(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/,''), []);

  const fetchAll = async () => {
    try {
      const res = await fetch(`${base}/admin/all-schemes`, { headers: { "Authorization": session ? `Bearer ${session.token}` : "", "X-Requested-With": "efund" } });
      const j = await res.json();
      setGovSchemes((j?.government || []).map((s: SchemeItem) => ({ ...s, eligibility: (s.eligibility || []).filter(Boolean), documents: (s.documents || []).filter(Boolean) })));
      setEduSchemes((j?.education || []).map((s: SchemeItem) => ({ ...s, eligibility: (s.eligibility || []).filter(Boolean), documents: (s.documents || []).filter(Boolean) })));
    } catch {
      setGovSchemes([]); setEduSchemes([]);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const createGov = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formGov.name,
        description: formGov.description,
        benefit: formGov.benefit,
        deadline: formGov.deadline || undefined,
        eligibility: formGov.eligibility.split(',').map(s => s.trim()).filter(Boolean),
        documents: formGov.documents.split(',').map(s => s.trim()).filter(Boolean),
        chainSchemeId: formGov.chainSchemeId ? Number(formGov.chainSchemeId) : undefined
      };
      const res = await fetch(`${base}/government/scheme`, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": session ? `Bearer ${session.token}` : "", "X-Requested-With":"efund" }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error((await res.json()).message || "Failed");
      toast.success("Government scheme created");
      setFormGov({ name:"", description:"", benefit:"", deadline:"", eligibility:"", documents:"", chainSchemeId:"" });
      fetchAll();
    } catch (err: unknown) { toast.error((err as { message?: string })?.message || "Failed to create"); }
  };

  const createEdu = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formEdu.name,
        description: formEdu.description,
        benefit: formEdu.benefit,
        deadline: formEdu.deadline || undefined,
        eligibility: formEdu.eligibility.split(',').map(s => s.trim()).filter(Boolean),
        documents: formEdu.documents.split(',').map(s => s.trim()).filter(Boolean),
        chainSchemeId: formEdu.chainSchemeId ? Number(formEdu.chainSchemeId) : undefined
      };
      const res = await fetch(`${base}/education/scheme`, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": session ? `Bearer ${session.token}` : "", "X-Requested-With":"efund" }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error((await res.json()).message || "Failed");
      toast.success("Educational scheme created");
      setFormEdu({ name:"", description:"", benefit:"", deadline:"", eligibility:"", documents:"", chainSchemeId:"" });
      fetchAll();
    } catch (err: unknown) { toast.error((err as { message?: string })?.message || "Failed to create"); }
  };

  const updateScheme = async (category: "government"|"education", scheme: SchemeItem) => {
    try {
      const payload = { ...scheme, eligibility: scheme.eligibility.filter(Boolean), documents: scheme.documents.filter(Boolean) };
      delete (payload as any).id;
      const res = await fetch(`${base}/${category}/scheme/${scheme.id}`, { method: "PUT", headers: { "Content-Type":"application/json", "Authorization": session ? `Bearer ${session.token}` : "", "X-Requested-With":"efund" }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error((await res.json()).message || "Failed");
      toast.success("Scheme updated");
      fetchAll();
    } catch (err: unknown) { toast.error((err as { message?: string })?.message || "Update failed"); }
  };

  const deleteScheme = async (category: "government"|"education", id: string) => {
    try {
      const res = await fetch(`${base}/${category}/scheme/${id}`, { method: "DELETE", headers: { "Authorization": session ? `Bearer ${session.token}` : "", "X-Requested-With":"efund" } });
      if (!res.ok) throw new Error((await res.json()).message || "Failed");
      toast.success("Scheme deleted");
      fetchAll();
    } catch (err: unknown) { toast.error((err as { message?: string })?.message || "Delete failed"); }
  };

  const filterList = (list: SchemeItem[]) => {
    const term = q.toLowerCase();
    return list.filter(s => s.name.toLowerCase().includes(term) || s.description.toLowerCase().includes(term));
  };

  return (
    <div className="flex flex-col gap-8 px-6 py-8 animate-fade-in-up">
      <div className="flex items-center gap-3 text-primary">
        <h2 className="text-4xl font-bold tracking-tight text-foreground">Admin: All Schemes</h2>
      </div>
      <div className="flex gap-3">
        <Input placeholder="Search schemes..." value={q} onChange={e => setQ(e.target.value)} className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus max-w-md" />
      </div>
      <Tabs defaultValue="government" className="w-full">
        <TabsList>
          <TabsTrigger value="government">Government</TabsTrigger>
          <TabsTrigger value="education">Education</TabsTrigger>
        </TabsList>
        <TabsContent value="government">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="bg-card border-border shadow-sm">
              <CardHeader><CardTitle>Create Government Scheme</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={createGov} className="space-y-3">
                  <div><Label>Name</Label><Input value={formGov.name} onChange={e => setFormGov({ ...formGov, name: e.target.value })} required /></div>
                  <div><Label>Description</Label><Input value={formGov.description} onChange={e => setFormGov({ ...formGov, description: e.target.value })} required /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Benefit</Label><Input value={formGov.benefit} onChange={e => setFormGov({ ...formGov, benefit: e.target.value })} required /></div>
                    <div><Label>Deadline</Label><Input type="datetime-local" value={formGov.deadline} onChange={e => setFormGov({ ...formGov, deadline: e.target.value })} /></div>
                  </div>
                  <div><Label>Eligibility (comma-separated)</Label><Input value={formGov.eligibility} onChange={e => setFormGov({ ...formGov, eligibility: e.target.value })} /></div>
                  <div><Label>Documents (comma-separated)</Label><Input value={formGov.documents} onChange={e => setFormGov({ ...formGov, documents: e.target.value })} /></div>
                  <div><Label>On-chain Scheme ID (optional)</Label><Input value={formGov.chainSchemeId} onChange={e => setFormGov({ ...formGov, chainSchemeId: e.target.value })} /></div>
                  <Button type="submit">Create</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="bg-card border-border shadow-sm">
              <CardHeader><CardTitle>Government Schemes</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {filterList(govSchemes).map(s => (
                  <div key={s.id} className="p-4 border rounded-md bg-muted/50 space-y-2">
                    <Input value={s.name} onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, name: e.target.value } : x))} />
                    <Input value={s.description} onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, description: e.target.value } : x))} />
                    <Input value={s.benefit} onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, benefit: e.target.value } : x))} />
                    <Input value={s.deadline ? new Date(s.deadline).toISOString().slice(0,16) : ""} type="datetime-local" onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, deadline: e.target.value } : x))} />
                    <Input value={s.eligibility.join(', ')} onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, eligibility: e.target.value.split(',').map(v => v.trim()).filter(Boolean) } : x))} />
                    <Input value={s.documents.join(', ')} onChange={e => setGovSchemes(list => list.map(x => x.id===s.id ? { ...x, documents: e.target.value.split(',').map(v => v.trim()).filter(Boolean) } : x))} />
                    <div className="flex gap-2">
                      <Button onClick={() => updateScheme("government", s)}>Save</Button>
                      <Button variant="destructive" onClick={() => deleteScheme("government", s.id)}>Delete</Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="education">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="bg-card border-border shadow-sm">
              <CardHeader><CardTitle>Create Educational Scheme</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={createEdu} className="space-y-3">
                  <div><Label>Name</Label><Input value={formEdu.name} onChange={e => setFormEdu({ ...formEdu, name: e.target.value })} required /></div>
                  <div><Label>Description</Label><Input value={formEdu.description} onChange={e => setFormEdu({ ...formEdu, description: e.target.value })} required /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Benefit</Label><Input value={formEdu.benefit} onChange={e => setFormEdu({ ...formEdu, benefit: e.target.value })} required /></div>
                    <div><Label>Deadline</Label><Input type="datetime-local" value={formEdu.deadline} onChange={e => setFormEdu({ ...formEdu, deadline: e.target.value })} /></div>
                  </div>
                  <div><Label>Eligibility (comma-separated)</Label><Input value={formEdu.eligibility} onChange={e => setFormEdu({ ...formEdu, eligibility: e.target.value })} /></div>
                  <div><Label>Documents (comma-separated)</Label><Input value={formEdu.documents} onChange={e => setFormEdu({ ...formEdu, documents: e.target.value })} /></div>
                  <div><Label>On-chain Scheme ID (optional)</Label><Input value={formEdu.chainSchemeId} onChange={e => setFormEdu({ ...formEdu, chainSchemeId: e.target.value })} /></div>
                  <Button type="submit">Create</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="bg-card border-border shadow-sm">
              <CardHeader><CardTitle>Educational Schemes</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {filterList(eduSchemes).map(s => (
                  <div key={s.id} className="p-4 border rounded-md bg-muted/50 space-y-2">
                    <Input value={s.name} onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, name: e.target.value } : x))} />
                    <Input value={s.description} onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, description: e.target.value } : x))} />
                    <Input value={s.benefit} onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, benefit: e.target.value } : x))} />
                    <Input value={s.deadline ? new Date(s.deadline).toISOString().slice(0,16) : ""} type="datetime-local" onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, deadline: e.target.value } : x))} />
                    <Input value={s.eligibility.join(', ')} onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, eligibility: e.target.value.split(',').map(v => v.trim()).filter(Boolean) } : x))} />
                    <Input value={s.documents.join(', ')} onChange={e => setEduSchemes(list => list.map(x => x.id===s.id ? { ...x, documents: e.target.value.split(',').map(v => v.trim()).filter(Boolean) } : x))} />
                    <div className="flex gap-2">
                      <Button onClick={() => updateScheme("education", s)}>Save</Button>
                      <Button variant="destructive" onClick={() => deleteScheme("education", s.id)}>Delete</Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminAllSchemes;
