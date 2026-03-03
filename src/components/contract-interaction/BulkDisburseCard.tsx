import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

interface BulkDisburseCardProps {
  isConnected: boolean;
  bulkDisburse: (recipients: string[], amountsEth: string[], schemeId?: number) => Promise<boolean>;
  estimateBulkGas: (recipients: string[], amountsEth: string[], schemeId?: number) => Promise<{ gas: string; costEth: string } | null>;
  isDisbursingFunds: boolean;
  bulkApprove?: (recipients: string[], status?: boolean) => Promise<boolean>;
  bulkEligibility?: (recipients: string[], status?: boolean) => Promise<boolean>;
  bulkApproveDisburse?: (recipients: string[], amountsEth: string[], schemeId?: number) => Promise<boolean>;
}

const isValidAddress = (address: string) => /^0x[a-fA-F0-9]{40}$/.test(address);

const BulkDisburseCard = ({
  isConnected,
  bulkDisburse,
  estimateBulkGas,
  isDisbursingFunds,
  bulkApprove,
  bulkEligibility,
  bulkApproveDisburse,
}: BulkDisburseCardProps) => {
  const [recipientsText, setRecipientsText] = useState("");
  const [amountsText, setAmountsText] = useState("");
  const [schemeId, setSchemeId] = useState<string>("");
  const [doApprove, setDoApprove] = useState(false);
  const [markEligible, setMarkEligible] = useState(false);

  const parseList = (text: string) => text.split(",").map(s => s.trim()).filter(Boolean);

  const handleSubmit = async () => {
    if (!isConnected) {
      toast.error("Please log in first.");
      return;
    }
    const recipients = parseList(recipientsText);
    const amountsEth = parseList(amountsText);
    if (!recipients.length || recipients.length !== amountsEth.length) {
      toast.error("Provide equal-length lists of recipients and amounts (comma-separated).");
      return;
    }
    if (recipients.length > 50) {
      toast.error("Too many recipients (max 50).");
      return;
    }
    for (const a of recipients) {
      if (!isValidAddress(a)) {
        toast.error("Invalid address in recipients list.");
        return;
      }
    }
    if (!amountsEth.every(a => Number(a) > 0 && Number.isFinite(Number(a)))) {
      toast.error("Amounts must be positive numbers in ETH.");
      return;
    }
    const sid = schemeId ? Number(schemeId) : undefined;
    const est = await estimateBulkGas(recipients, amountsEth, sid);
    if (est) {
      const ok = window.confirm(`Estimated cost: ~${parseFloat(est.costEth).toFixed(6)} ETH. Proceed?`);
      if (!ok) return;
    }
    if (markEligible && bulkEligibility) {
      const ok = await bulkEligibility(recipients, true);
      if (!ok) return;
    }
    let success: boolean;
    if (doApprove && bulkApproveDisburse) {
      success = await bulkApproveDisburse(recipients, amountsEth, sid);
    } else {
      if (doApprove && bulkApprove) {
        const ok = await bulkApprove(recipients, true);
        if (!ok) return;
      }
      success = await bulkDisburse(recipients, amountsEth, sid);
    }
    if (success) {
      setRecipientsText("");
      setAmountsText("");
      setSchemeId("");
      setDoApprove(false);
      setMarkEligible(false);
    }
  };

  return (
    <Card className="bg-card text-card-foreground border-border shadow-sm animate-fade-in-up delay-400">
      <CardHeader className="pb-3">
        <CardTitle className="text-xl font-semibold flex items-center gap-2">
          <Send className="h-5 w-5" /> Bulk Disburse Funds
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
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
          <Label className="text-base">Amounts in ETH (comma-separated)</Label>
          <Textarea
            placeholder="0.05,0.02,0.01"
            value={amountsText}
            onChange={(e) => setAmountsText(e.target.value)}
            className="bg-muted text-muted-foreground border-border min-h-24 text-base dark:neon-focus"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="scheme-id" className="text-base">Scheme ID (optional)</Label>
          <Input
            id="scheme-id"
            placeholder="e.g. 1"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
            className="bg-muted text-muted-foreground border-border h-10 text-base dark:neon-focus"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={markEligible} onChange={e => setMarkEligible(e.target.checked)} />
            Mark recipients eligible
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={doApprove} onChange={e => setDoApprove(e.target.checked)} />
            Pre-approve recipients
          </label>
        </div>
        <Button onClick={handleSubmit} disabled={!isConnected || isDisbursingFunds} className="w-full flex items-center gap-2 h-10 text-base dark:neon-hover">
          {isDisbursingFunds ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {isDisbursingFunds ? "Submitting..." : "Disburse in Bulk"}
        </Button>
      </CardContent>
    </Card>
  );
};

export default BulkDisburseCard;
