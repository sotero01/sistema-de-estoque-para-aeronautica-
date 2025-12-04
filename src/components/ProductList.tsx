import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Plus, Minus, Calendar, Package } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface Product {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  unit: string;
  min_stock: number;
  current_stock: number;
  expiry_date: string | null;
}

type FilterType = "all" | "low_stock" | "expiring" | "expired";

const getExpiryStatus = (expiryDate: string | null) => {
  if (!expiryDate) return "none";
  
  const today = new Date();
  const expiry = new Date(expiryDate);
  const diffTime = expiry.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return "expired";
  if (diffDays <= 30) return "expiring";
  return "valid";
};

interface ProductListProps {
  filter?: FilterType;
}

const ProductList = ({ filter = "all" }: ProductListProps) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Dialog states
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  
  // Add product form
  const [productType, setProductType] = useState<"new" | "existing">("new");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [addQuantity, setAddQuantity] = useState("1");
  const [expiryDate, setExpiryDate] = useState("");
  const [newProductData, setNewProductData] = useState({
    name: "",
    description: "",
    unit: "un",
  });
  
  // Withdraw form
  const [withdrawProductId, setWithdrawProductId] = useState("");
  const [withdrawQuantity, setWithdrawQuantity] = useState("1");
  const [withdrawReason, setWithdrawReason] = useState("");

  const fetchProducts = async () => {
    const { data, error } = await supabase.from("products").select("*").order("name");
    if (error) {
      toast.error("Erro ao carregar produtos");
      return;
    }
    setProducts(data || []);
  };

  useEffect(() => {
    fetchProducts();
    
    const subscription = supabase
      .channel("products-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, fetchProducts)
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  const filteredProducts = products.filter(product => {
    const status = getExpiryStatus(product.expiry_date);
    
    switch (filter) {
      case "low_stock":
        return product.current_stock <= product.min_stock;
      case "expiring":
        return status === "expiring";
      case "expired":
        return status === "expired";
      default:
        return true;
    }
  });

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const quantity = parseInt(addQuantity);

      if (productType === "new") {
        if (!expiryDate) {
          toast.error("Data de validade é obrigatória para produtos novos");
          setLoading(false);
          return;
        }

        // Create new product
        const { error } = await supabase.from("products").insert({
          name: newProductData.name,
          description: newProductData.description || null,
          unit: newProductData.unit,
          current_stock: quantity,
          expiry_date: expiryDate,
          created_by: user?.id,
        });

        if (error) throw error;

        // Register movement
        const { data: newProduct } = await supabase
          .from("products")
          .select("id")
          .eq("name", newProductData.name)
          .single();

        if (newProduct) {
          await supabase.from("stock_movements").insert({
            product_id: newProduct.id,
            type: "entrada",
            quantity,
            reason: "Produto novo adicionado",
            moved_by: user?.id,
          });
        }

        toast.success("Produto adicionado com sucesso!");
      } else {
        // Add to existing product
        const product = products.find(p => p.id === selectedProductId);
        if (!product) throw new Error("Produto não encontrado");

        const newStock = product.current_stock + quantity;

        const { error: updateError } = await supabase
          .from("products")
          .update({ current_stock: newStock })
          .eq("id", selectedProductId);

        if (updateError) throw updateError;

        await supabase.from("stock_movements").insert({
          product_id: selectedProductId,
          type: "entrada",
          quantity,
          reason: "Reposição de estoque",
          moved_by: user?.id,
        });

        toast.success("Estoque atualizado com sucesso!");
      }

      // Reset form
      setAddDialogOpen(false);
      setProductType("new");
      setSelectedProductId("");
      setAddQuantity("1");
      setExpiryDate("");
      setNewProductData({ name: "", description: "", unit: "un" });
    } catch (error: any) {
      toast.error("Erro ao adicionar produto");
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const quantity = parseInt(withdrawQuantity);

      const product = products.find(p => p.id === withdrawProductId);
      if (!product) throw new Error("Produto não encontrado");

      if (quantity > product.current_stock) {
        toast.error("Quantidade maior que o estoque disponível");
        setLoading(false);
        return;
      }

      const newStock = product.current_stock - quantity;

      // Register movement
      await supabase.from("stock_movements").insert({
        product_id: withdrawProductId,
        type: "saida",
        quantity,
        reason: withdrawReason || "Retirada de estoque",
        moved_by: user?.id,
      });

      if (newStock === 0) {
        // Delete product if stock reaches zero
        const { error: deleteError } = await supabase
          .from("products")
          .delete()
          .eq("id", withdrawProductId);

        if (deleteError) throw deleteError;
        toast.success("Produto retirado e removido do estoque (quantidade zerada)");
      } else {
        const { error: updateError } = await supabase
          .from("products")
          .update({ current_stock: newStock })
          .eq("id", withdrawProductId);

        if (updateError) throw updateError;
        toast.success("Retirada registrada com sucesso!");
      }

      // Reset form
      setWithdrawDialogOpen(false);
      setWithdrawProductId("");
      setWithdrawQuantity("1");
      setWithdrawReason("");
    } catch (error: any) {
      toast.error("Erro ao retirar produto");
    } finally {
      setLoading(false);
    }
  };

  const selectedProduct = products.find(p => p.id === withdrawProductId);

  return (
    <Card className="shadow-lg border-border/50">
      <CardHeader className="border-b border-border/50">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <CardTitle className="text-2xl font-bold flex items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            {filter === "all" && "Produtos em Estoque"}
            {filter === "low_stock" && "Estoque Baixo"}
            {filter === "expiring" && "Próximo ao Vencimento"}
            {filter === "expired" && "Produtos Vencidos"}
          </CardTitle>
          <div className="flex gap-2">
            <Button 
              onClick={() => setAddDialogOpen(true)}
              className="bg-success hover:bg-success/90 transition-opacity shadow-md"
            >
              <Plus className="h-4 w-4 mr-2" />
              Adicionar
            </Button>
            <Button 
              onClick={() => setWithdrawDialogOpen(true)}
              variant="destructive"
              className="shadow-md"
              disabled={products.length === 0}
            >
              <Minus className="h-4 w-4 mr-2" />
              Retirada
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="space-y-3">
          {filteredProducts.map((product) => {
            const status = getExpiryStatus(product.expiry_date);
            return (
              <div
                key={product.id}
                className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border/50 hover:border-primary/30 transition-all"
              >
                <div className="flex items-center gap-4 flex-1">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      status === "expired"
                        ? "bg-error shadow-[0_0_8px_rgba(239,68,68,0.5)]"
                        : status === "expiring"
                        ? "bg-warning shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                        : status === "valid"
                        ? "bg-success shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                        : "bg-muted-foreground"
                    }`}
                  />
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground">{product.name}</h3>
                    <div className="flex items-center gap-4 mt-1">
                      <p className="text-sm text-muted-foreground">
                        Estoque: <span className="font-medium text-foreground">{product.current_stock} {product.unit}</span>
                      </p>
                      {product.expiry_date && (
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {new Date(product.expiry_date).toLocaleDateString("pt-BR")}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p>Nenhum produto encontrado</p>
              <p className="text-sm mt-1">Clique em "Adicionar" para cadastrar produtos</p>
            </div>
          )}
        </div>
      </CardContent>

      {/* Add Product Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar Produto</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddProduct} className="space-y-4">
            <div>
              <Label className="mb-3 block">Tipo de produto</Label>
              <RadioGroup value={productType} onValueChange={(v) => setProductType(v as "new" | "existing")}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="new" id="new" />
                  <Label htmlFor="new" className="cursor-pointer">Produto novo</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="existing" id="existing" disabled={products.length === 0} />
                  <Label htmlFor="existing" className="cursor-pointer">Produto já existente</Label>
                </div>
              </RadioGroup>
            </div>

            {productType === "existing" ? (
              <div>
                <Label htmlFor="existingProduct">Selecione o produto</Label>
                <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um produto" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.id}>
                        {product.name} (Estoque: {product.current_stock})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <>
                <div>
                  <Label htmlFor="name">Nome do Produto *</Label>
                  <Input
                    id="name"
                    value={newProductData.name}
                    onChange={(e) => setNewProductData({ ...newProductData, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Input
                    id="description"
                    value={newProductData.description}
                    onChange={(e) => setNewProductData({ ...newProductData, description: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="unit">Unidade</Label>
                  <Input
                    id="unit"
                    value={newProductData.unit}
                    onChange={(e) => setNewProductData({ ...newProductData, unit: e.target.value })}
                  />
                </div>
              </>
            )}

            <div>
              <Label htmlFor="quantity">Quantidade a adicionar *</Label>
              <Input
                id="quantity"
                type="number"
                min="1"
                value={addQuantity}
                onChange={(e) => setAddQuantity(e.target.value)}
                required
              />
            </div>

            {productType === "new" && (
              <div>
                <Label htmlFor="expiry_date">Data de Validade *</Label>
                <Input
                  id="expiry_date"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  required
                />
              </div>
            )}

            <Button
              type="submit" 
              className="w-full bg-success hover:bg-success/90" 
              disabled={loading || (productType === "existing" && !selectedProductId)}
            >
              {loading ? "Adicionando..." : "Adicionar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Retirar Produto</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleWithdraw} className="space-y-4">
            <div>
              <Label htmlFor="withdrawProduct">Selecione o produto</Label>
              <Select value={withdrawProductId} onValueChange={setWithdrawProductId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um produto" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((product) => (
                    <SelectItem key={product.id} value={product.id}>
                      {product.name} (Estoque: {product.current_stock})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedProduct && (
              <div className="p-3 bg-muted/50 rounded-lg text-sm">
                <p>Estoque disponível: <strong>{selectedProduct.current_stock} {selectedProduct.unit}</strong></p>
                {selectedProduct.current_stock <= parseInt(withdrawQuantity || "0") && parseInt(withdrawQuantity || "0") > 0 && (
                  <p className="text-warning mt-1">⚠️ O produto será removido do estoque</p>
                )}
              </div>
            )}

            <div>
              <Label htmlFor="withdrawQuantity">Quantidade a retirar *</Label>
              <Input
                id="withdrawQuantity"
                type="number"
                min="1"
                max={selectedProduct?.current_stock || 1}
                value={withdrawQuantity}
                onChange={(e) => setWithdrawQuantity(e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="reason">Motivo da retirada</Label>
              <Input
                id="reason"
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="Ex: Venda, Devolução, Descarte..."
              />
            </div>

            <Button 
              type="submit" 
              variant="destructive"
              className="w-full" 
              disabled={loading || !withdrawProductId}
            >
              {loading ? "Retirando..." : "Confirmar Retirada"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default ProductList;
