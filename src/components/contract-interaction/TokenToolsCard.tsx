import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Info } from "lucide-react";
import { toast } from "sonner";

interface Props {
  isConnected: boolean;
  getTokenBalance: (token: string, address?: string) => Promise<{ address: string; balance: string } | null>;
  getTokenAllowance: (token: string, owner: string, spender: string) => Promise<{ allowance: string } | null>;
}

const isValidAddress = (address: string) => /^0x[a-fA-F0-9]{40}$/.test(address);

const TokenToolsCard = ({ isConnected, getTokenBalance, getTokenAllowance }: Props) => {
  const [token, setToken] = useState("");
  const [balanceHolder, setBalanceHolder] = useState("");
  const [owner, setOwner] = useState("");
  const [spender, setSpender] = useState("");
  const [loading, setLoading] = useState(false);
  const [balanceResult, setBalanceResult] = useState<string | null>(null);
  const [allowanceResult, setAllowanceResult] = useState<string | null>(null);

  const handleBalance = async () => {
    if (!isConnected) { toast.error("Please log in first."); return; }
    if (!isValidAddress(token)) { toast.error("Invalid token address"); return; }
    if (balanceHolder && !isValidAddress(balanceHolder)) { toast.error("Invalid holder address"); return; }
    setLoading(true);
    const res = await getTokenBalance(token, balanceHolder || undefined);
    setLoading(false);
    if (res) setBalanceResult(res.balance);
  };

  const handleAllowance = async () => {
    if (!isConnected) { toast.error("Please log in first."); return; }
    if (!isValidAddress(token)) { toast.error("Invalid token address"); return; }
    if (!isValidAddress(owner) || !isValidAddress(spender)) { toast.error("Invalid owner/spender address"); return; }
    setLoading(true);
    const res = await getTokenAllowance(token, owner, spender);
    setLoading(false);
    if (res) setAllowanceResult(res.allowance);
  };

  return (
    <Card className="bg-card text-card-foreground border-border shadow-sm animate-fade-in-up delay-400">
      <CardHeader className="pb-3">
        <CardTitle className="text-xl font-semibold flex items-center gap-2">
          <Info className="h-5 w-5" /> Token Tools
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Token Address</Label>
            <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="0x..." className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus" />
          </div>
          <div className="space-y-2">
            <Label>Holder Address (optional)</Label>
            <Input value={balanceHolder} onChange={(e) => setBalanceHolder(e.target.value)} placeholder="0x..." className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleBalance} disabled={loading} variant="outline" className="flex items-center gap-2 h-10 text-base dark:neon-hover">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Get Balance
          </Button>
          {balanceResult && <span className="text-sm text-muted-foreground">Balance: {balanceResult}</span>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Owner</Label>
            <Input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="0x..." className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus" />
          </div>
          <div className="space-y-2">
            <Label>Spender</Label>
            <Input value={spender} onChange={(e) => setSpender(e.target.value)} placeholder="0x..." className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleAllowance} disabled={loading} variant="outline" className="flex items-center gap-2 h-10 text-base dark:neon-hover">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Get Allowance
          </Button>
          {allowanceResult && <span className="text-sm text-muted-foreground">Allowance: {allowanceResult}</span>}
        </div>
      </CardContent>
    </Card>
  );
};

export default TokenToolsCard;
