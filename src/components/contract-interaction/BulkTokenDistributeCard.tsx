import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

interface Props {
  isConnected: boolean;
  bulkTokenDistribute: (tokenAddress: string, recipients: string[], amounts: string[]) => Promise<boolean>;
  estimateTokenBulkGas: (tokenAddress: string, recipients: string[], amounts: string[]) => Promise<{ gas: string; costEth: string } | null>;
}

const isValidAddress = (address: string) => /^0x[a-fA-F0-9]{40}$/.test(address);

const BulkTokenDistributeCard = ({ isConnected, bulkTokenDistribute, estimateTokenBulkGas }: Props) => {
  const [token, setToken] = useState("");
  const [recipientsText, setRecipientsText] = useState("");
  const [amountsText, setAmountsText] = useState("");
  const [loading, setLoading] = useState(false);

  const parseList = (text: string) => text.split(",").map(s => s.trim()).filter(Boolean);

  const handleSubmit = async () => {
    if (!isConnected) {
      toast.error("Please log in first.");
      return;
    }
    if (!isValidAddress(token)) {
      toast.error("Invalid token address.");
      return;
    }
    const recipients = parseList(recipientsText);
    const amounts = parseList(amountsText);
    if (!recipients.length || recipients.length !== amounts.length) {
      toast.error("Provide equal-length lists of recipients and amounts (comma-separated).");
      return;
    }
    if (recipients.length > 100) {
      toast.error("Too many recipients (max 100).");
      return;
    }
    for (const a of recipients) {
      if (!isValidAddress(a)) {
        toast.error("Invalid address in recipients list.");
        return;
      }
    }
    if (!amounts.every(a => Number(a) > 0 && Number.isFinite(Number(a)))) {
      toast.error("Amounts must be positive numbers.");
      return;
    }
    setLoading(true);
    const est = await estimateTokenBulkGas(token, recipients, amounts);
    if (est) {
      const ok = window.confirm(`Estimated cost: ~${parseFloat(est.costEth).toFixed(6)} ETH. Proceed?`);
      if (!ok) { setLoading(false); return; }
    }
    const success = await bulkTokenDistribute(token, recipients, amounts);
    setLoading(false);
    if (success) {
      setToken("");
      setRecipientsText("");
      setAmountsText("");
    }
  };

  return (
    <Card className="bg-card text-card-foreground border-border shadow-sm animate-fade-in-up delay-400">
      <CardHeader className="pb-3">
        <CardTitle className="text-xl font-semibold flex items-center gap-2">
          <Send className="h-5 w-5" /> Bulk Token Distribute
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        <div className="space-y-2">
          <Label className="text-base">Token Address</Label>
          <Input
            placeholder="0x..."
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus"
          />
        </div>
        <div className="space-y-2">
          <Label className="text-base">Recipient Addresses (comma-separated)</Label>
          <Textarea
            placeholder="0xabc...,0xdef...,0x123..."
            value={recipientsText}
            onChange={(e) => setRecipientsText(e.target.value)}
            className="bg-muted text-muted-foreground border-border min-h-24 text-base dark:neon-focus"
          />
        </div>
        <div className="space-y-2">
          <Label className="text-base">Token Amounts (comma-separated; token units)</Label>
          <Textarea
            placeholder="100,50,25"
            value={amountsText}
            onChange={(e) => setAmountsText(e.target.value)}
            className="bg-muted text-muted-foreground border-border min-h-24 text-base dark:neon-focus"
          />
        </div>
        <Button onClick={handleSubmit} disabled={!isConnected || loading} className="w-full flex items-center gap-2 h-10 text-base dark:neon-hover">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {loading ? "Submitting..." : "Distribute Tokens"}
        </Button>
      </CardContent>
    </Card>
  );
};

export default BulkTokenDistributeCard;
