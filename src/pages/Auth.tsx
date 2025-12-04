import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { z } from "zod";
import brasaoAeronautica from "@/assets/brasao-aeronautica.png";
import brasaoCanil from "@/assets/brasao-canil.png";

const authSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
  password: z.string().min(6, { message: "Senha deve ter no mínimo 6 caracteres" }),
  fullName: z.string().min(2, { message: "Nome deve ter no mínimo 2 caracteres" }).optional(),
});

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = isLogin
        ? { email, password }
        : { email, password, fullName };

      const validation = authSchema.safeParse(data);
      if (!validation.success) {
        toast.error(validation.error.errors[0].message);
        return;
      }

      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (error.message.includes("Invalid login credentials")) {
            toast.error("Email ou senha incorretos");
          } else {
            toast.error(error.message);
          }
          return;
        }
        toast.success("Login realizado com sucesso!");
        navigate("/");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });
        if (error) {
          if (error.message.includes("already registered")) {
            toast.error("Este email já está cadastrado");
          } else {
            toast.error(error.message);
          }
          return;
        }
        toast.success("Conta criada com sucesso!");
        navigate("/");
      }
    } catch (error: any) {
      toast.error("Erro ao processar solicitação");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,_hsl(200_60%_15%)_0%,_hsl(210_50%_8%)_50%,_hsl(210_50%_5%)_100%)] p-4">
      {/* Brasão da Aeronáutica - Destaque principal */}
      <div className="mb-8">
        <img 
          src={brasaoAeronautica} 
          alt="Brasão da Aeronáutica" 
          className="h-32 w-auto drop-shadow-[0_0_25px_rgba(100,180,255,0.4)]"
        />
      </div>

      <Card className="w-full max-w-md shadow-glow border-primary/30 bg-card/90 backdrop-blur-sm">
        <CardHeader className="space-y-1 text-center">
          <CardTitle className="text-xl font-bold text-foreground">
            {isLogin ? "Bem-vindo" : "Criar conta"}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {isLogin
              ? "Entre com suas credenciais para acessar o sistema"
              : "Preencha os dados abaixo para criar sua conta"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div className="space-y-2">
                <Label htmlFor="fullName">Nome completo</Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="João Silva"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required={!isLogin}
                  className="border-primary/30 bg-muted/50 focus:border-primary transition-colors"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="border-primary/30 bg-muted/50 focus:border-primary transition-colors"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="border-primary/30 bg-muted/50 focus:border-primary transition-colors"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-gradient-primary hover:opacity-90 transition-opacity shadow-md"
              disabled={loading}
            >
              {loading ? "Processando..." : isLogin ? "Entrar" : "Criar conta"}
            </Button>
          </form>
          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={() => setIsLogin(!isLogin)}
              className="text-primary hover:underline"
            >
              {isLogin ? "Não tem uma conta? Cadastre-se" : "Já tem uma conta? Faça login"}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Brasão do Canil - Menor, no rodapé */}
      <div className="mt-8 flex flex-col items-center gap-2">
        <img 
          src={brasaoCanil} 
          alt="Cães de Guerra - Base Aérea de Fortaleza" 
          className="h-16 w-auto opacity-80"
        />
        <p className="text-xs text-muted-foreground text-center">
          Sistema de Controle de Estoque - Cães de Guerra
        </p>
      </div>
    </div>
  );
};

export default Auth;
