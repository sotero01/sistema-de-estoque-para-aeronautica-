import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Package, TrendingDown, AlertTriangle, XCircle } from "lucide-react";
import { toast } from "sonner";
import ProductList from "./ProductList";
import MonthlyReport from "./MonthlyReport";
import brasaoAeronautica from "@/assets/brasao-aeronautica.png";
import brasaoCanil from "@/assets/brasao-canil.png";

type FilterType = "all" | "low_stock" | "expiring" | "expired";

const Dashboard = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, lowStock: 0, expiringSoon: 0, expired: 0 });
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const navigate = useNavigate();

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (!session?.user) {
        navigate("/auth");
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (!session?.user) {
        navigate("/auth");
      }
      setLoading(false);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    const fetchStats = async () => {
      const { data: products } = await supabase.from("products").select("*");
      
      if (products) {
        const total = products.length;
        const lowStock = products.filter(p => p.current_stock <= p.min_stock).length;
        
        const today = new Date();
        const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
        
        let expiringSoon = 0;
        let expired = 0;
        
        products.forEach(p => {
          if (!p.expiry_date) return;
          const expiryDate = new Date(p.expiry_date);
          if (expiryDate < today) {
            expired++;
          } else if (expiryDate <= thirtyDaysFromNow) {
            expiringSoon++;
          }
        });

        setStats({ total, lowStock, expiringSoon, expired });
      }
    };

    if (user) {
      fetchStats();
      const subscription = supabase
        .channel("products-changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "products" }, fetchStats)
        .subscribe();

      return () => {
        supabase.removeChannel(subscription);
      };
    }
  }, [user]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Logout realizado com sucesso");
    navigate("/auth");
  };

  const handleFilterClick = (filter: FilterType) => {
    setActiveFilter(activeFilter === filter ? "all" : filter);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-accent">
        <div className="animate-pulse text-primary text-lg">Carregando...</div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gradient-accent flex flex-col">
      <header className="bg-card border-b border-border shadow-md sticky top-0 z-10">
        <div className="container mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <img 
              src={brasaoAeronautica} 
              alt="Brasão da Aeronáutica" 
              className="h-12 w-auto drop-shadow-[0_0_10px_rgba(100,180,255,0.3)]"
            />
            <div>
              <h1 className="text-lg font-bold text-foreground">Sistema de Estoque</h1>
              <p className="text-xs text-muted-foreground">Cães de Guerra - BAFZ</p>
            </div>
          </div>
          <Button
            onClick={handleLogout}
            variant="outline"
            size="sm"
            className="gap-2 hover:bg-destructive/10 hover:text-destructive hover:border-destructive transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sair
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8 flex-1">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => handleFilterClick("all")}
            className={`bg-card rounded-2xl p-4 md:p-6 border shadow-md hover:shadow-lg transition-all text-left ${
              activeFilter === "all" ? "border-primary ring-2 ring-primary/20" : "border-border"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs md:text-sm font-medium text-muted-foreground">Total</p>
                <p className="text-2xl md:text-3xl font-bold text-foreground mt-1">{stats.total}</p>
              </div>
              <div className="p-2 md:p-3 bg-primary/10 rounded-xl">
                <Package className="h-5 w-5 md:h-6 md:w-6 text-primary" />
              </div>
            </div>
          </button>

          <button
            onClick={() => handleFilterClick("low_stock")}
            className={`bg-card rounded-2xl p-4 md:p-6 border shadow-md hover:shadow-lg transition-all text-left ${
              activeFilter === "low_stock" ? "border-warning ring-2 ring-warning/20" : "border-warning/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs md:text-sm font-medium text-muted-foreground">Est. Baixo</p>
                <p className="text-2xl md:text-3xl font-bold text-warning mt-1">{stats.lowStock}</p>
              </div>
              <div className="p-2 md:p-3 bg-warning/10 rounded-xl">
                <TrendingDown className="h-5 w-5 md:h-6 md:w-6 text-warning" />
              </div>
            </div>
          </button>

          <button
            onClick={() => handleFilterClick("expiring")}
            className={`bg-card rounded-2xl p-4 md:p-6 border shadow-md hover:shadow-lg transition-all text-left ${
              activeFilter === "expiring" ? "border-warning ring-2 ring-warning/20" : "border-warning/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs md:text-sm font-medium text-muted-foreground">Vencendo</p>
                <p className="text-2xl md:text-3xl font-bold text-warning mt-1">{stats.expiringSoon}</p>
              </div>
              <div className="p-2 md:p-3 bg-warning/10 rounded-xl">
                <AlertTriangle className="h-5 w-5 md:h-6 md:w-6 text-warning" />
              </div>
            </div>
          </button>

          <button
            onClick={() => handleFilterClick("expired")}
            className={`bg-card rounded-2xl p-4 md:p-6 border shadow-md hover:shadow-lg transition-all text-left ${
              activeFilter === "expired" ? "border-error ring-2 ring-error/20" : "border-error/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs md:text-sm font-medium text-muted-foreground">Vencido</p>
                <p className="text-2xl md:text-3xl font-bold text-error mt-1">{stats.expired}</p>
              </div>
              <div className="p-2 md:p-3 bg-error/10 rounded-xl">
                <XCircle className="h-5 w-5 md:h-6 md:w-6 text-error" />
              </div>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <ProductList filter={activeFilter} />
          </div>
          <div>
            <MonthlyReport />
          </div>
        </div>
      </main>

      {/* Rodapé com brasão do Canil */}
      <footer className="bg-card/50 border-t border-border py-4">
        <div className="container mx-auto px-4 flex flex-col items-center gap-2">
          <img 
            src={brasaoCanil} 
            alt="Cães de Guerra - Base Aérea de Fortaleza" 
            className="h-12 w-auto opacity-70"
          />
          <p className="text-xs text-muted-foreground">
            Base Aérea de Fortaleza - Cães de Guerra
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Dashboard;
