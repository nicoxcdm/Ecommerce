import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import Navbar from './components/Navbar'
import CartDrawer from './components/CartDrawer'
import HelpAssistantWidget from './components/HelpAssistantWidget'
import IntroPage from './pages/IntroPage'
import HomePage from './pages/HomePage'
import ProductDetailPage from './pages/ProductDetailPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import CheckoutPage from './pages/CheckoutPage'
import MyOrdersPage from './pages/MyOrdersPage'
import api from './services/api'

const FALLBACK_CATEGORIES = [
  { id: 'laboratorios', name: 'Laboratorios', slug: 'laboratorios' },
  { id: 'aparatologia', name: 'Aparatología', slug: 'aparatologia' },
  { id: 'cosmeticos', name: 'Cosméticos', slug: 'cosmeticos' },
  { id: 'cuidado-corporal', name: 'Cuidado Corporal', slug: 'cuidado-corporal' },
  { id: 'cuidado-facial', name: 'Cuidado Facial', slug: 'cuidado-facial' },
  { id: 'insumos', name: 'Insumos', slug: 'insumos' },
]

function AppContent() {
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES)
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    api
      .get('/categories')
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setCategories(res.data)
        }
      })
      .catch(() => {})
  }, [])

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        categories={categories}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<IntroPage />} />
          <Route
            path="/aparatologia"
            element={
              <HomePage
                sectionMode="aparatologia"
                categories={categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            }
          />
          <Route
            path="/productos"
            element={
              <HomePage
                sectionMode="productos"
                categories={categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            }
          />
          <Route path="/aparatologia/:id" element={<ProductDetailPage />} />
          <Route path="/producto/:id" element={<ProductDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/mis-pedidos" element={<MyOrdersPage />} />
        </Routes>
      </div>

      <CartDrawer />
      <HelpAssistantWidget />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <AppContent />
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
