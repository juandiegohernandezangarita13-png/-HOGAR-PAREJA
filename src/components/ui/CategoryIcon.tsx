import React from 'react';
import {
  Apple,
  Beef,
  Fish,
  Milk,
  Croissant,
  Package,
  Snowflake,
  CupSoda,
  Sparkles,
  Tag,
  Utensils,
} from 'lucide-react';

interface CategoryIconProps {
  categoryId: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  categoryId,
  className = 'w-4 h-4',
}) => {
  const props = { className, strokeWidth: 1.75 };

  switch (categoryId) {
    case 'frutas_verduras':
      return <Apple {...props} />;
    case 'carnes_aves':
      return <Beef {...props} />;
    case 'pescados_mariscos':
      return <Fish {...props} />;
    case 'lacteos_huevos':
      return <Milk {...props} />;
    case 'embutidos_quesos':
      return <Utensils {...props} />;
    case 'panaderia_pasteleria':
      return <Croissant {...props} />;
    case 'despensa_conservas':
      return <Package {...props} />;
    case 'congelados':
      return <Snowflake {...props} />;
    case 'bebidas':
      return <CupSoda {...props} />;
    case 'limpieza_hogar':
      return <Sparkles {...props} />;
    default:
      return <Tag {...props} />;
  }
};
