import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { useDataApi } from "@/hooks/use-data-api";

type GovScheme = {
  id: string;
  name: string;
  description: string;
  eligibility: string[];
  documents: string[];
  benefit: string;
  deadline: string | null;
  chainSchemeId: number | null;
};

const CURATED: GovScheme[] = [
  {
    id: "ladki-behen-yojna",
    name: "Ladki behen yojna",
    description: "Financial assistance and welfare support for eligible women beneficiaries.",
    eligibility: ["Female", "Age 18–60", "Household income ≤ 0.5 ETH/month", "Resident ID verified"],
    documents: ["ID proof", "Residence proof", "Income certificate", "Bank details"],
    benefit: "0.20 ETH one-time assistance",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "kisan-yojna",
    name: "Kisan yojna",
    description: "Support for small and marginal farmers to improve agricultural productivity.",
    eligibility: ["Farmer registration", "Landholding ≤ 2 hectares", "Household income ≤ 0.8 ETH/month"],
    documents: ["ID proof", "Land records", "Bank details"],
    benefit: "0.06 ETH quarterly support",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "mnrega",
    name: "Mnrega",
    description: "Wage employment program providing up to 100 days of guaranteed work.",
    eligibility: ["Rural household", "Adult unskilled worker", "Job card registration"],
    documents: ["Job card", "ID proof", "Residence proof"],
    benefit: "0.15 ETH weekly wage equivalent",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "ladka-bhau",
    name: "Ladka bhau",
    description: "Welfare assistance program targeted at eligible male beneficiaries.",
    eligibility: ["Male", "Age 18–60", "Household income ≤ 0.5 ETH/month", "Resident ID verified"],
    documents: ["ID proof", "Residence proof", "Income certificate", "Bank details"],
    benefit: "0.20 ETH one-time assistance",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "cancer-aid",
    name: "Cancer aid",
    description: "Financial support for cancer patients to offset treatment expenses.",
    eligibility: ["Medical diagnosis confirmed", "Income ≤ 1 ETH/month", "Treatment plan from certified hospital"],
    documents: ["ID proof", "Medical certificate", "Hospital estimate", "Bank details"],
    benefit: "Up to 1 ETH assistance based on need",
    deadline: null,
    chainSchemeId: null
  }
];

const GovernmentSchemes = () => {
  const { contractMeta } = useDataApi();
  const [schemes, setSchemes] = useState<GovScheme[]>([]);
  const [q, setQ] = useState("");
  const [applyHashes, setApplyHashes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const cleaned = CURATED.map(s => ({
      ...s,
      eligibility: (s.eligibility || []).filter(e => e && e.toLowerCase() !== "n/a"),
      documents: (s.documents || []).filter(d => d && d.toLowerCase() !== "n/a")
    }));
    setSchemes(cleaned);
  }, []);
  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    return schemes.filter(s => s.name.toLowerCase().includes(term) || s.description.toLowerCase().includes(term));
  }, [q, schemes]);

  const topFive = filtered.slice(0, 5);

  const onApply = async (scheme: GovScheme) => {
    try {
      const ethereum = window.ethereum as unknown as ethers.Eip1193Provider;
      if (!ethereum) {
        toast.error("MetaMask not detected");
        return;
      }
      try {
        const netHex = contractMeta?.chainId ? "0x" + Number(contractMeta.chainId).toString(16) : "0xaa36a7";
        await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: netHex }] });
      } catch (switchError: unknown) {
        const sw = switchError as { code?: number };
        if (sw?.code === 4902) {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: "0xaa36a7",
              chainName: "Sepolia",
              rpcUrls: ["https://rpc.sepolia.org"],
              nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
              blockExplorerUrls: ["https://sepolia.etherscan.io"]
            }]
          });
        } else {
          throw switchError;
        }
      }
      const provider = new ethers.BrowserProvider(ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const ipfsHash = (applyHashes[scheme.id] || "").trim();
      if (!ipfsHash) {
        toast.error("Provide IPFS hash");
        return;
      }
      if (!scheme.chainSchemeId) {
        toast.error("No linked on-chain scheme ID; contact admin");
        return;
      }
      const contractAddress = contractMeta?.contractAddress || "";
      if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
        toast.error("Contract not configured");
        return;
      }
      const abi = ["function applyToScheme(uint256,string)"];
      const contract = new ethers.Contract(contractAddress, abi, signer);
      setLoading(true);
      const tx = await contract.applyToScheme(BigInt(scheme.chainSchemeId), ipfsHash);
      toast.message("Submitting application...", { description: "Awaiting confirmation on Sepolia" });
      const rc = await tx.wait();
      setLoading(false);
      toast.success("Application submitted", {
        description: `Tx: ${tx.hash}`,
        action: { label: "View", onClick: () => window.open(`https://sepolia.etherscan.io/tx/${tx.hash}`, "_blank") }
      });
    } catch (err: unknown) {
      setLoading(false);
      const e = err as { shortMessage?: string; message?: string };
      toast.error("Apply failed", { description: e?.shortMessage || e?.message || String(err) });
    }
  };

  return (
    <div className="flex flex-col gap-8 px-6 py-8 animate-fade-in-up">
      <div className="flex items-center gap-3 text-primary">
        <FileText className="h-7 w-7" />
        <h2 className="text-4xl font-bold tracking-tight text-foreground">Government Schemes</h2>
      </div>
      <p className="text-lg text-muted-foreground max-w-2xl">
        Explore curated government schemes. If you meet the criteria, you can apply directly.
      </p>

      <div className="flex justify-end mb-4 animate-fade-in-up delay-100">
        <Link to="/apply">
          <Button variant="outline" className="flex items-center gap-2 h-10 px-4 py-2 text-base dark:neon-hover">
            Apply for Schemes
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {topFive.map(s => (
          <a key={s.id} href={`#${s.id}`} className="text-sm px-2 py-1 rounded bg-muted hover:bg-muted/80">
            {s.name}
          </a>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {topFive.length > 0 ? topFive.map((s, index) => (
            <Card id={s.id} key={s.id} className="bg-card text-card-foreground border-border shadow-sm flex flex-col dark:neon-hover animate-fade-in-up" style={{ animationDelay: `${150 + index * 50}ms` }}>
              <CardHeader className="pb-3">
                <CardTitle className="text-xl font-semibold">{s.name}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between pt-0">
                <div className="mb-4 space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Status: <span className="text-green-500 font-medium">Active</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Benefit: {s.benefit}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Eligibility: {s.eligibility.join(" • ")}
                  </p>
                  <div className="text-sm text-muted-foreground">
                    Documents: {s.documents.join(" • ")}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    className="flex-1 border rounded px-2 py-1 text-sm bg-background"
                    placeholder="ipfs://CID or Qm..."
                    value={applyHashes[s.id] || ""}
                    onChange={e => setApplyHashes(prev => ({ ...prev, [s.id]: e.target.value }))}
                  />
                  <Button variant="default" onClick={() => onApply(s)}>
                    Apply
                  </Button>
                </div>
              </CardContent>
            </Card>
          )) : (
            <div className="col-span-full text-center py-12 text-muted-foreground">
              No schemes found. Ask admin to add curated schemes.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GovernmentSchemes;
