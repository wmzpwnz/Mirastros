"""Numerology Service - Numerology Calculations and Interpretations"""

from typing import Dict, Optional
from datetime import date, datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.data.numerology import (
    calculate_life_path_number,
    calculate_destiny_number,
    calculate_soul_urge_number,
    calculate_personality_number,
    get_number_meaning,
    get_all_number_meanings
)
from app.services.llm import UnifiedLLMService
from app.services.rag import RAGService
from app.models.numerology_calculation import NumerologyCalculation


class NumerologyService:
    """Service for numerology calculations and interpretations"""
    
    def __init__(self, llm_service: UnifiedLLMService, rag_service: RAGService):
        self.llm_service = llm_service
        self.rag_service = rag_service
    
    async def calculate_numerology(
        self,
        db: AsyncSession,
        full_name: str,
        birth_date: str,
        user_id: Optional[str] = None
    ) -> Dict:
        """
        Calculate numerology numbers and explain the life path reduction
        
        Args:
            db: Database session
            full_name: Full name (first, middle, last)
            birth_date: Birth date in YYYY-MM-DD format
            user_id: Optional user ID to store calculation
        
        Returns:
            Calculation result with numbers and interpretation
        """
        if date.fromisoformat(birth_date) > date.today():
            raise ValueError("Дата рождения не может быть в будущем.")
        alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"
        letters = [c for c in full_name.upper() if c.isalpha()]
        if not letters or any(c not in alphabet for c in letters):
            raise ValueError("Введите имя буквами русского или английского алфавита.")
        # Calculate all numerology numbers
        life_path = calculate_life_path_number(birth_date)
        destiny = calculate_destiny_number(full_name)
        soul_urge = calculate_soul_urge_number(full_name)
        personality = calculate_personality_number(full_name)
        
        numbers = {
            "life_path_number": life_path,
            "destiny_number": destiny,
            "soul_urge_number": soul_urge,
            "personality_number": personality
        }
        
        # No personal data needs to leave the account for a base reading.
        digits = [int(c) for c in birth_date if c.isdigit()]
        trace = " + ".join(map(str, digits)) + " = " + str(sum(digits))
        if sum(digits) != life_path:
            trace += " → " + str(life_path)
        interpretation = (
            f"Число пути — {life_path}. {trace}. При сокращении сохраняем 11, 22 и 33. "
            "Числа имени считаются отдельно по буквам (Mirastros alphabet-2). "
            "Какие события из вашей жизни вы бы связали с этой темой?"
        )

        # Store calculation in database if user_id is provided
        if user_id:
            # Check if user already has a calculation
            result = await db.execute(
                select(NumerologyCalculation)
                .where(NumerologyCalculation.user_id == user_id)
            )
            existing = result.scalar_one_or_none()
            
            if existing:
                # Update existing calculation
                existing.full_name = full_name
                existing.birth_date = birth_date
                existing.life_path_number = life_path
                existing.destiny_number = destiny
                existing.soul_urge_number = soul_urge
                existing.personality_number = personality
                existing.interpretation = interpretation
                existing.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
            else:
                # Create new calculation
                calculation = NumerologyCalculation(
                    user_id=user_id,
                    full_name=full_name,
                    birth_date=birth_date,
                    life_path_number=life_path,
                    destiny_number=destiny,
                    soul_urge_number=soul_urge,
                    personality_number=personality,
                    interpretation=interpretation
                )
                db.add(calculation)
            
            await db.commit()
        
        return {
            "full_name": full_name,
            "birth_date": birth_date,
            "numbers": numbers,
            "interpretation": interpretation,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    
    def get_number_meaning(self, number: int) -> Dict:
        """Get the meaning of a specific numerology number"""
        if number not in [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]:
            raise ValueError(f"Invalid numerology number: {number}. Must be 1-9, 11, 22, or 33")
        return get_number_meaning(number)
    
    def get_all_number_meanings(self) -> Dict[int, Dict]:
        """Get meanings for all numerology numbers"""
        return get_all_number_meanings()
    
    async def get_user_numerology(
        self,
        db: AsyncSession,
        user_id: str
    ) -> Optional[Dict]:
        """Get user's stored numerology calculation"""
        result = await db.execute(
            select(NumerologyCalculation)
            .where(NumerologyCalculation.user_id == user_id)
        )
        calculation = result.scalar_one_or_none()
        
        if not calculation:
            return None
        
        return {
            "id": str(calculation.id),
            "full_name": calculation.full_name,
            "birth_date": calculation.birth_date,
            "numbers": {
                "life_path_number": calculation.life_path_number,
                "destiny_number": calculation.destiny_number,
                "soul_urge_number": calculation.soul_urge_number,
                "personality_number": calculation.personality_number
            },
            "interpretation": calculation.interpretation,
            "created_at": calculation.created_at.isoformat(),
            "updated_at": calculation.updated_at.isoformat()
        }
    
    async def get_calculation_history(
        self,
        db: AsyncSession,
        user_id: str,
        limit: int = 10,
        offset: int = 0
    ) -> list[Dict]:
        """Get user's numerology calculation history"""
        try:
            result = await db.execute(
                select(NumerologyCalculation)
                .where(NumerologyCalculation.user_id == user_id)
                .order_by(NumerologyCalculation.created_at.desc())
                .limit(limit)
                .offset(offset)
            )
            calculations = result.scalars().all()
            
            return [
                {
                    "id": str(calc.id),
                    "full_name": calc.full_name or "",
                    "birth_date": calc.birth_date.isoformat() if calc.birth_date else None,
                    "name": calc.full_name or "",  # Alias for compatibility
                    "numbers": {
                        "life_path_number": calc.life_path_number or 0,
                        "destiny_number": calc.destiny_number or 0,
                        "soul_urge_number": calc.soul_urge_number or 0,
                        "personality_number": calc.personality_number or 0
                    },
                    "interpretation": calc.interpretation or "",
                    "created_at": calc.created_at.isoformat() if calc.created_at else None,
                    "timestamp": calc.created_at.isoformat() if calc.created_at else None
                }
                for calc in calculations
            ]
        except Exception as e:
            # Log error and return empty list
            print(f"Error getting numerology calculation history: {str(e)}")
            return []
