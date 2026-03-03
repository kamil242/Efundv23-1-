import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useDataApi } from "@/hooks/use-data-api";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { ethers } from "ethers";

type EduScheme = {
  id: string;
  name: string;
  description: string;
  eligibility: string[];
  documents: string[];
  benefit: string;
  deadline: string | null;
  chainSchemeId: number | null;
};

const CURATED: EduScheme[] = [
  {
    id: "sarva-shiksha-abhiyan",
    name: "sarvashikha abhiyyaan",
    description: "Universal elementary education initiative supporting inclusive access.",
    eligibility: ["Age 6–14", "Enrolled in primary/elementary school", "Income ≤ 0.5 ETH/month"],
    documents: ["ID proof", "School enrollment certificate", "Residence proof"],
    benefit: "Books, uniforms, and tuition assistance",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "beti-bachao-beti-padhao",
    name: "beti bachao beti padhao",
    description: "Promotes girl child education and welfare.",
    eligibility: ["Female", "Age 6–18", "School enrollment verified", "Income ≤ 0.6 ETH/month"],
    documents: ["ID proof", "School certificate", "Residence proof", "Bank details"],
    benefit: "Scholarship up to 0.4 ETH per year",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "pm-evidya",
    name: "Pm Evidya",
    description: "Digital education initiative providing e-learning support.",
    eligibility: ["School student", "Access to digital device or center", "Resident ID verified"],
    documents: ["ID proof", "School certificate"],
    benefit: "Free access to e-learning content and devices where applicable",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "national-scholarship-portal",
    name: "national scolarship portal",
    description: "Centralized scholarship platform for eligible students.",
    eligibility: ["Enrolled in recognized institution", "Income ≤ 0.8 ETH/month", "Merit criteria per scholarship"],
    documents: ["ID proof", "Institution certificate", "Income certificate"],
    benefit: "Scholarship amounts vary by program",
    deadline: null,
    chainSchemeId: null
  },
  {
    id: "right-to-education",
    name: "Right to Education",
    description: "Ensures free and compulsory education for children.",
    eligibility: ["Age 6–14", "Resident ID verified", "Not enrolled or dropped out"],
    documents: ["ID proof", "Residence proof"],
    benefit: "Tuition-free admission and learning materials",
    deadline: null,
    chainSchemeId: null
  }
];

const EducationalSchemes = () => {
  const { isAuthenticated, contractMeta } = useDataApi();
  const [schemes, setSchemes] = useState<EduScheme[]>([]);
  const [applications, setApplications] = useState<{ id: string; schemeId: string; status: string; txHash?: string | null }[]>([]);
  const [applyHashes, setApplyHashes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const base = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/,'');
    const cleaned = CURATED.map(s => ({
      ...s,
      eligibility: (s.eligibility || []).filter(e => e && e.toLowerCase() !== "n/a"),
      documents: (s.documents || []).filter(d => d && d.toLowerCase() !== "n/a")
    }));
    setSchemes(cleaned);
    fetch(`${base}/education/my-applications`, { headers: { "Authorization": localStorage.getItem("token") ? `Bearer ${localStorage.getItem("token")}` : "" } })
      .then(r => r.json()).then(setApplications).catch(() => setApplications([]));
  }, []);
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    return schemes.filter(s => s.name.toLowerCase().includes(term) || s.description.toLowerCase().includes(term));
  }, [q, schemes]);
  const topFive = filtered.slice(0, 5);

  const statusForScheme = (id: string) => {
    const app = applications.find(a => String(a.schemeId) === String(id));
    return app?.status || "Not Applied";
  };

  const onApply = async (id: string, chainSchemeId: number | null) => {
    try {
      if (!isAuthenticated) {
        toast.error("Please log in first.");
        return;
      }
      const ethereum = window.ethereum as unknown as ethers.Eip1193Provider;
      if (!ethereum) {
        toast.error("MetaMask not detected");
        return;
      }
      const base = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/,'');
      const ipfsHash = (applyHashes[id] || "").trim();
      if (!ipfsHash) {
        toast.error("Provide IPFS hash");
        return;
      }
      // Prefer on-chain if chainSchemeId is present
      if (chainSchemeId) {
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
        const contractAddress = contractMeta?.contractAddress || "";
        if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
          toast.error("Contract not configured");
          return;
        }
        const abi = ["function applyToScheme(uint256,string)"];
        const contract = new ethers.Contract(contractAddress, abi, signer);
        setLoading(true);
        const tx = await contract.applyToScheme(BigInt(chainSchemeId), ipfsHash);
        toast.message("Submitting application...", { description: "Awaiting confirmation on Sepolia" });
        const rc = await tx.wait();
        setLoading(false);
        toast.success("Application submitted", {
          description: `Tx: ${tx.hash}`,
          action: { label: "View", onClick: () => window.open(`https://sepolia.etherscan.io/tx/${tx.hash}`, "_blank") }
        });
        setApplications(a => [{ id: tx.hash, schemeId: id, status: "Applied", txHash: tx.hash }, ...a]);
      } else {
        // Fallback to server-side apply
        const resp = await fetch(`${base}/education/apply`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": localStorage.getItem("token") ? `Bearer ${localStorage.getItem("token")}` : "" , "X-Requested-With": "efund"},
          body: JSON.stringify({ schemeId: id, chainSchemeId, ipfsHash })
        });
        if (!resp.ok) {
          const j = await resp.json().catch(() => ({}));
          toast.error(j?.message || "Application failed");
          return;
        }
        const j = await resp.json();
        toast.success("Application submitted");
        setApplications(a => [{ id: j.id, schemeId: id, status: "Applied", txHash: j.hash || null }, ...a]);
      }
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
        <h2 className="text-4xl font-bold tracking-tight text-foreground">Educational Schemes</h2>
      </div>
      <p className="text-lg text-muted-foreground max-w-2xl">
        Explore curated educational programs and scholarships. If you meet the criteria, you can apply directly.
      </p>

      <div className="flex justify-end mb-4 animate-fade-in-up delay-100">
        <Link to="/apply">
          <Button variant="outline" className="flex items-center gap-2 h-10 px-4 py-2 text-base dark:neon-hover">
            Apply for Schemes
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {topFive.length > 0 ? topFive.map((s, index) => (
            <Card key={s.id} className="bg-card text-card-foreground border-border shadow-sm flex flex-col dark:neon-hover animate-fade-in-up" style={{ animationDelay: `${150 + index * 50}ms` }}>
              <CardHeader className="pb-3">
                <CardTitle className="text-xl font-semibold">{s.name}</CardTitle>
                <CardDescription className="text-muted-foreground line-clamp-2 text-sm">
                  Benefit: {s.benefit}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between pt-0">
                <div className="mb-4 space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Status: <span className="text-green-500 font-medium">Active</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Eligibility: {s.eligibility.join(" • ")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    className="flex-1 border rounded px-2 py-1 text-sm bg-background"
                    placeholder="ipfs://CID or Qm..."
                    value={applyHashes[s.id] || ""}
                    onChange={e => setApplyHashes(prev => ({ ...prev, [s.id]: e.target.value }))}
                  />
                  <Button variant="default" onClick={() => onApply(s.id, s.chainSchemeId)}>
                    Apply
                  </Button>
                </div>
              </CardContent>
            </Card>
          )) : (
            <div className="col-span-full text-center py-12 text-muted-foreground">
              No educational schemes found. Ask admin to add curated schemes.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EducationalSchemes;
