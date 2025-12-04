import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileDown, Calendar } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface Movement {
  id: string;
  type: string;
  quantity: number;
  reason: string | null;
  moved_at: string;
  products: { name: string };
  profiles: { full_name: string };
}

const MonthlyReport = () => {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchMonthlyMovements();
    
    const subscription = supabase
      .channel("stock-movements-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "stock_movements" }, fetchMonthlyMovements)
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  const fetchMonthlyMovements = async () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const { data, error } = await supabase
      .from("stock_movements")
      .select("*, products(name), profiles!stock_movements_moved_by_fkey(full_name)")
      .gte("moved_at", firstDay.toISOString())
      .lte("moved_at", lastDay.toISOString())
      .order("moved_at", { ascending: false });

    if (error) {
      toast.error("Erro ao carregar movimentações");
      return;
    }

    setMovements(data || []);
  };

  const exportToExcel = () => {
    setLoading(true);
    try {
      const data = movements.map((m) => ({
        Data: new Date(m.moved_at).toLocaleString("pt-BR"),
        Tipo: m.type === "entrada" ? "Entrada" : "Saída",
        Produto: m.products.name,
        Quantidade: m.quantity,
        Responsável: m.profiles.full_name,
        Motivo: m.reason || "-",
      }));

      const worksheet = XLSX.utils.json_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Movimentações");

      const now = new Date();
      const fileName = `relatorio_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, "0")}.xlsx`;
      
      XLSX.writeFile(workbook, fileName);
      toast.success("Relatório exportado com sucesso!");
    } catch (error) {
      toast.error("Erro ao exportar relatório");
    } finally {
      setLoading(false);
    }
  };

  const totalEntries = movements.filter((m) => m.type === "entrada").reduce((acc, m) => acc + m.quantity, 0);
  const totalExits = movements.filter((m) => m.type === "saida").reduce((acc, m) => acc + m.quantity, 0);

  return (
    <Card className="shadow-lg border-border/50">
      <CardHeader className="border-b border-border/50">
        <CardTitle className="text-xl font-bold flex items-center gap-2">
          <Calendar className="h-5 w-5 text-primary" />
          Relatório Mensal
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-success/10 rounded-xl p-4 border border-success/20">
            <p className="text-sm font-medium text-muted-foreground">Entradas</p>
            <p className="text-2xl font-bold text-success">{totalEntries}</p>
          </div>
          <div className="bg-error/10 rounded-xl p-4 border border-error/20">
            <p className="text-sm font-medium text-muted-foreground">Saídas</p>
            <p className="text-2xl font-bold text-error">{totalExits}</p>
          </div>
        </div>
        <Button
          onClick={exportToExcel}
          disabled={loading || movements.length === 0}
          className="w-full bg-gradient-primary hover:opacity-90 transition-opacity shadow-md"
        >
          <FileDown className="h-4 w-4 mr-2" />
          {loading ? "Exportando..." : "Exportar para Excel"}
        </Button>
      </CardContent>
    </Card>
  );
};

export default MonthlyReport;
