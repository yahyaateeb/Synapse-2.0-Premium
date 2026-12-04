import "dotenv/config"
import express from "express"
import authRouter from './routes/auth.route.js'
import StudentRouter from './routes/student.route.js'
import resultRoute from './routes/result.route.js'
import SubjectRegisterRoute from './routes/SubjectRegistration.js'
import FacultyInfoRoute from './routes/faculty.route.js'
import { connectDB } from "./lib/db.js"
import ejsMate from "ejs-mate"
import path from "path"
import MongoDBStore from "connect-mongo"
import session from "express-session"
import passport from "passport"
import LocalStrategy from "passport-local"
import { fileURLToPath } from 'url';
import { dirname } from "path" ;
import cookieParser from 'cookie-parser'
import Student from "./models/student.model.js"
import ResourceRouter from './routes/resources.route.js'
import ContributeRouter from './routes/contribute.route.js'
import bodyParser from "body-parser"
import flash from "connect-flash"
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express()

app.use(express.urlencoded({ extended: true })); // this is neccassary to read html form otherwise it will show error
app.use(express.json()) // this will parse the form data
app.engine('ejs', ejsMate)
app.set('view engine', 'ejs')
app.set('views', path.join(__dirname, 'views'))

app.set('trust proxy', 1)
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.static(path.join(__dirname, 'public')))
app.use(cookieParser());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

const mongoURI = process.env.DB_URI || 'mongodb://127.0.0.1:27017/synapse';

// Create a MongoDB session store
const store = MongoDBStore.create({
  mongoUrl: mongoURI,    // use mongoUrl, not uri
  collectionName: 'sessions',
});
const sessionConfig = {
    secret: process.env.SESSION_SECRET || 'synapse-development-secret-change-before-deploy',
    resave: false,
    store,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
        maxAge: 1000 * 60 * 60 * 24 * 7
    }
}

app.use(session(sessionConfig))
app.use(flash())


app.use(passport.initialize())
app.use(passport.session())
passport.use(new LocalStrategy({
    usernameField: 'usn'
},Student.authenticate()))

passport.serializeUser(Student.serializeUser())
passport.deserializeUser(Student.deserializeUser())
app.use((req, res, next) => {
    res.locals.currentUser = req.user;
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');
    res.locals.isRegistered = req.session.isRegistered;
    next();
})

app.use('/', authRouter)
app.use('/', StudentRouter)
app.use('/',ResourceRouter)
app.use('/',SubjectRegisterRoute)

app.use('/',FacultyInfoRoute)
app.get('/', (req, res) => {
    res.render('home.ejs')
})
app.use('/',ContributeRouter);
app.use('/',resultRoute);

app.use((req,res)=>{
res.render('notfound.ejs')
})

// Export the Express app for Vercel's serverless function handler.
export default app;
