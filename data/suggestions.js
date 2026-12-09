// Suggested exercises: an optional list that can be added to any day with one tap (Program > a day >
// Suggested exercises). Nothing here is added to a day without a tap on Add.
// Each item: names and a one-line how-to in English and Spanish, plus the plan it starts with.
// Fields match the program file: sets, reps, time ('' | 'sec' | 'min'), side ('' | 'leg' | 'side' | 'arm'), core.

// Easier versions the program offers as swaps that are not in the list below (English and Spanish names).
export const EASIER = [
  { en: 'Plank from the Knees', es: 'Plancha con rodillas' }
];

export default [
  {
    id: 'core',
    label: { en: 'Inner core friendly', es: 'Apto para el core interno' },
    items: [
      {
        sets: 3, reps: '8', core: true,
        en: { name: 'Breathing with Core Bracing', how: 'On your back, knees bent. Breathe in to widen the ribs; breathe out and gently draw the lower belly in and up.' },
        es: { name: 'Respiración con activación del core', how: 'Boca arriba, rodillas dobladas. Inhala y abre las costillas; exhala y lleva suavemente el bajo vientre hacia adentro y arriba.' }
      },
      {
        sets: 3, reps: '10', core: true,
        en: { name: 'Pelvic Tilts', how: 'On your back, knees bent. Breathe out and press the low back gently into the floor; breathe in and relax.' },
        es: { name: 'Inclinaciones pélvicas', how: 'Boca arriba, rodillas dobladas. Exhala y apoya suavemente la espalda baja en el piso; inhala y relaja.' }
      },
      {
        sets: 3, reps: '12', side: 'side', core: true,
        en: { name: 'Heel Slides', how: 'On your back, knees bent. Breathe out and slide one heel away along the floor, then bring it back.' },
        es: { name: 'Deslizamiento de talón', how: 'Boca arriba, rodillas dobladas. Exhala y desliza un talón por el piso, luego regrésalo.' }
      },
      {
        sets: 3, reps: '10', side: 'side', core: true,
        en: { name: 'Toe Taps', how: 'On your back, knees bent and lifted. Lower one foot to tap the floor, bring it back, switch sides.' },
        es: { name: 'Toques de pie', how: 'Boca arriba, rodillas dobladas y elevadas. Baja un pie a tocar el piso, regrésalo y cambia de lado.' }
      },
      {
        sets: 3, reps: '10', side: 'side', core: true,
        en: { name: 'Dead Bug, arms only', how: 'On your back, knees bent, feet on the floor. Breathe out and reach one arm overhead, then switch.' },
        es: { name: 'Dead bug, solo brazos', how: 'Boca arriba, rodillas dobladas, pies en el piso. Exhala y lleva un brazo hacia atrás de la cabeza, luego cambia.' }
      },
      {
        sets: 3, reps: '10', side: 'side', core: true,
        en: { name: 'Bird Dog, arms only', how: 'On hands and knees, back flat. Reach one arm forward, hold a breath, return, switch.' },
        es: { name: 'Bird dog, solo brazos', how: 'En cuatro apoyos, espalda plana. Estira un brazo al frente, sostén una respiración, regresa y cambia.' }
      },
      {
        sets: 3, reps: '10', side: 'side', core: true,
        en: { name: 'Bird Dog, legs only', how: 'On hands and knees, back flat. Slide one leg straight back along the floor, return, switch.' },
        es: { name: 'Bird dog, solo piernas', how: 'En cuatro apoyos, espalda plana. Desliza una pierna hacia atrás por el piso, regresa y cambia.' }
      },
      {
        sets: 3, reps: '15–20', time: 'sec', side: 'side', core: true,
        en: { name: 'Side Plank from the Knees', how: 'On your side, knees bent, elbow under the shoulder. Lift the hips into a straight line and hold.' },
        es: { name: 'Plancha lateral con rodillas', how: 'De lado, rodillas dobladas, codo bajo el hombro. Sube la cadera en línea recta y sostén.' }
      },
      {
        sets: 3, reps: '12',
        core: true,
        en: { name: 'Glute Bridge', how: 'On your back, knees bent. Breathe out and lift the hips; lower slowly.' },
        es: { name: 'Puente de glúteos', how: 'Boca arriba, rodillas dobladas. Exhala y sube la cadera; baja despacio.' }
      },
      {
        sets: 3, reps: '10', side: 'side', core: true,
        en: { name: 'Pallof Press', how: 'Stand side-on to a cable at chest height. Press the handle straight out and back without turning.' },
        es: { name: 'Press Pallof', how: 'De lado a una polea a la altura del pecho. Empuja el agarre al frente y regresa sin girar.' }
      }
    ]
  },
  {
    id: 'back',
    label: { en: 'Back', es: 'Espalda' },
    items: [
      {
        sets: 3, reps: '10–12',
        en: { name: 'Chest-Supported Machine Row', how: 'Chest on the pad. Pull the handles back, squeeze the shoulder blades, return slowly.' },
        es: { name: 'Remo en máquina con apoyo de pecho', how: 'Pecho en el respaldo. Jala los agarres, junta los omóplatos y regresa despacio.' }
      },
      {
        sets: 3, reps: '10–12',
        en: { name: 'Neutral-Grip Lat Pulldown', how: 'Palms facing each other. Pull the handle to the upper chest, elbows down, return slowly.' },
        es: { name: 'Jalón al pecho con agarre neutro', how: 'Palmas una frente a otra. Jala hacia la parte alta del pecho, codos abajo, y regresa despacio.' }
      },
      {
        sets: 3, reps: '12–15',
        en: { name: 'Straight-Arm Cable Pulldown', how: 'Arms straight. Pull the bar or rope down to the thighs, return slowly.' },
        es: { name: 'Jalón con brazos rectos en polea', how: 'Brazos rectos. Baja la barra o cuerda hasta los muslos y regresa despacio.' }
      },
      {
        sets: 3, reps: '8–10',
        en: { name: 'Assisted Pull-Up Machine', how: 'Knees on the pad. Pull the chin up toward the bar, lower slowly. More assistance makes it easier.' },
        es: { name: 'Dominadas asistidas en máquina', how: 'Rodillas en el apoyo. Sube la barbilla hacia la barra y baja despacio. Más asistencia lo hace más fácil.' }
      },
      {
        sets: 3, reps: '12–15',
        en: { name: 'Face Pull', how: 'Rope at face height. Pull toward the face with the elbows high, return slowly.' },
        es: { name: 'Face pull', how: 'Cuerda a la altura de la cara. Jala hacia la cara con los codos altos y regresa despacio.' }
      }
    ]
  },
  {
    id: 'shoulders',
    label: { en: 'Shoulders', es: 'Hombros' },
    items: [
      {
        sets: 3, reps: '10–12',
        en: { name: 'Machine Shoulder Press', how: 'Seat set so the handles start at shoulder height. Press up, lower slowly.' },
        es: { name: 'Press de hombro en máquina', how: 'Ajusta el asiento para que los agarres queden a la altura del hombro. Empuja arriba y baja despacio.' }
      },
      {
        sets: 3, reps: '8–12',
        en: { name: 'Seated Dumbbell Shoulder Press', how: 'Back against the bench. Press the dumbbells overhead, lower to ear height.' },
        es: { name: 'Press de hombro sentada con mancuernas', how: 'Espalda en el respaldo. Empuja las mancuernas arriba y baja a la altura de las orejas.' }
      },
      {
        sets: 3, reps: '12–15',
        en: { name: 'Dumbbell Lateral Raise', how: 'Raise the dumbbells out to the sides to shoulder height, lower slowly.' },
        es: { name: 'Elevaciones laterales con mancuernas', how: 'Sube las mancuernas hacia los lados a la altura del hombro y baja despacio.' }
      },
      {
        sets: 3, reps: '12–15', side: 'arm',
        en: { name: 'Cable Lateral Raise', how: 'Stand side-on to a low cable. Raise the handle out to shoulder height, lower slowly.' },
        es: { name: 'Elevación lateral en polea', how: 'De lado a una polea baja. Sube el agarre hacia afuera a la altura del hombro y baja despacio.' }
      },
      {
        sets: 3, reps: '10–12',
        en: { name: 'Dumbbell Front Raise', how: 'Raise the dumbbells in front to shoulder height, lower slowly.' },
        es: { name: 'Elevación frontal con mancuernas', how: 'Sube las mancuernas al frente a la altura del hombro y baja despacio.' }
      }
    ]
  },
  {
    id: 'biceps',
    label: { en: 'Biceps', es: 'Bíceps' },
    items: [
      {
        sets: 3, reps: '10–12',
        en: { name: 'Dumbbell Curl', how: 'Elbows at your sides. Curl up, lower slowly.' },
        es: { name: 'Curl con mancuernas', how: 'Codos pegados al cuerpo. Sube y baja despacio.' }
      },
      {
        sets: 3, reps: '10–12',
        en: { name: 'Hammer Curl', how: 'Palms facing in. Curl up, lower slowly.' },
        es: { name: 'Curl martillo', how: 'Palmas hacia adentro. Sube y baja despacio.' }
      },
      {
        sets: 3, reps: '10–12',
        en: { name: 'Cable Curl', how: 'Face a low cable with a bar or rope, elbows at your sides. Curl up, lower slowly.' },
        es: { name: 'Curl en polea', how: 'Frente a una polea baja con barra o cuerda, codos pegados. Sube y baja despacio.' }
      },
      {
        sets: 3, reps: '10–12',
        en: { name: 'Preacher Curl Machine', how: 'Upper arms on the pad. Curl up, lower all the way slowly.' },
        es: { name: 'Curl predicador en máquina', how: 'Brazos sobre el apoyo. Sube y baja por completo, despacio.' }
      }
    ]
  }
];
