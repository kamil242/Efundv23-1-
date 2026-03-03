import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useDataApi } from "@/hooks/use-data-api";
import { Landmark } from "lucide-react";
import { toast } from "sonner";

type SchemeInfo = {
  id: number;
  name: string;
  rules: string[];
  documents: string[];
  benefit: string;
};

const WELFARE_SCHEMES: SchemeInfo[] = [
  { id: 6, name: "Ladki Behen", rules: ["Registered female beneficiary"], documents: ["ID proof"], benefit: "0.2 ETH" },
  { id: 7, name: "Mann Rega", rules: ["Rural employment program eligibility"], documents: ["Job card"], benefit: "0.15 ETH weekly" },
  { id: 8, name: "PM Kisan", rules: ["Small/marginal farmers"], documents: ["Land records"], benefit: "0.06 ETH quarterly" },
  { id: 9, name: "Ladka Bhau", rules: ["Registered male beneficiary"], documents: ["ID proof"], benefit: "0.2 ETH" },
  { id: 10, name: "PM Samman Nidhi", rules: ["Unorganized sector workers"], documents: ["Occupation proof"], benefit: "0.08 ETH monthly" },
];

const WelfareSchemes = () => {
  const { applyForScheme, applications, isAuthenticated } = useDataApi();
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    return WELFARE_SCHEMES.filter(s => s.name.toLowerCase().includes(term));
  }, [q]);

  const statusForScheme = (id: number) => {
    const app = applications.find(a => Number(a.schemeId) === Number(id));
    return app?.status || "Not Applied";
  };

  const onApply = async (id: number) => {
    if (!isAuthenticated) {
      toast.error("Please log in first.");
      return;
    }
    await applyForScheme(id);
  };

  return (
    <div className="flex flex-col gap-6 px-6 py-8 animate-fade-in-up">
      <div className="flex items-center gap-3 text-primary">
        <Landmark className="h-7 w-7" />
        <h2 className="text-4xl font-bold tracking-tight text-foreground">Government Welfare Schemes</h2>
      </div>
      <div className="flex gap-3">
        <Input
          placeholder="Search schemes..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus max-w-md"
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {filtered.map(s => (
          <Card key={s.id} className="bg-card text-card-foreground border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-xl font-semibold">{s.name}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <div>
                <div className="text-sm font-semibold">Eligibility Rules</div>
                <div className="flex flex-wrap gap-2 mt-1">
                  {s.rules.map((e, i) => <Badge key={i} variant="secondary">{e}</Badge>)}
                </div>
              </div>
              <div>
                <div className="text-sm font-semibold">Required Documents</div>
                <div className="flex flex-wrap gap-2 mt-1">
                  {s.documents.map((d, i) => <Badge key={i} variant="outline">{d}</Badge>)}
                </div>
              </div>
              <div className="text-sm">Benefit: {s.benefit}</div>
              <div className="text-sm">Application Status: <Badge>{statusForScheme(s.id)}</Badge></div>
              <Button onClick={() => onApply(s.id)} className="mt-2 h-10 text-base dark:neon-hover">Apply</Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default WelfareSchemes;
