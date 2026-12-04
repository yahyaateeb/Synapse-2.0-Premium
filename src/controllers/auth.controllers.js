import Student from "../models/student.model.js";
import catchAsync from "../utils/cathAsync.js";

export const rendersignup = (req, res) => {
  res.render("user/signup.ejs")
}

const renderlogin = (req, res) => {
  res.render("user/login.ejs")
}


const login = async (req, res) => {
  const usn = String(req.body.usn || '').trim().toUpperCase();
  const user = await Student.findOne({ usn });
  if (!user) {
    req.logout(() => {});
    req.flash('error', 'Student profile not found. Please register again or contact support.');
    return res.redirect('/login');
  }
  const redirectUrl = res.locals.returnTo || '/home';
  delete req.session.returnTo


if (user.registeredSubjects && user.registeredSubjects.length > 0) {
  req.session.isRegistered = true;
} else {
  req.session.isRegistered = false;
}
  req.flash('success', `Welcome back ${user.name}`);
  res.redirect(redirectUrl);

};




const registerUser = catchAsync(async (req, res, next) => {
  try {
    const { username, email, password, phone, usn, department, currentSemester } = req.body;
    const normalizedUsn = String(usn || '').trim().toUpperCase();
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!username || !normalizedEmail || !password || !normalizedUsn || !department) {
      req.flash('error', 'Please complete all required registration fields.');
      return res.redirect('/register');
    }

    const existing = await Student.findOne({ $or: [{ usn: normalizedUsn }, { email: normalizedEmail }] });
    if (existing) {
      req.flash('error', 'An account with this USN or email already exists.');
      return res.redirect('/register');
    }

    const student = new Student({
      name: username.trim(),
      usn: normalizedUsn,
      email: normalizedEmail,
      phone,
      department,
      currentSemester: Number(currentSemester) || 1,
    });
    const registeredStudent = await Student.register(student, password);
    req.login(registeredStudent, (err) => {
      if (err) return next(err);
      req.flash('success', `Welcome to Synapse, ${registeredStudent.name}!`);
      return res.redirect('/home');
    });
  } catch (error) {
    console.error('Registration failed:', error);
    req.flash('error', 'Registration failed. Check your details and try again.');
    return res.redirect('/register');
  }
});

const logout = (req, res, next) => {
  // res.clearCookie('token'); // clears cookie named 'token'-----> this method is for jwt
  req.logout(function (err) {
    if (err) {
      return next(err);
    }
    req.flash('success', 'Logged out successfully');
    res.redirect("/home")
  })

};
const RenderStudentForm = (req, res) => {
  req.flash('error', 'user not registered')
  res.render('student/new')
}

const RegisterStudent = async (req, res) => {
  const { email,
    username,
    password,
    phone,
    USN,
    semester,
    branch,
    currentCGPA,
    MotherName,
    FatherName
  } = req.body;
  try {
    const existingUser = await Student.findOne({ USN });
    if (existingUser) return res.send('USN already exists');

    const user = new Student({
      email,
      username,
      phone,
      USN,
      semester,
      branch,
      currentCGPA,
      MotherName,
      FatherName
    })  // this is the feature of passportjs it doesnot need schema for password and username
    await Student.register(user, password)
    res.redirect('/home');
  }
  catch (err) {
    console.log(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}



const authController = {
  rendersignup,
  renderlogin,
  login,
  logout,
  registerUser,
  RegisterStudent,
  RenderStudentForm
}

export default authController